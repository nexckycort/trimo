import {
  type BlendMode,
  type EffectKind,
  type EngineTimeline,
  writeTransformAt,
} from '@trimo/core'
import { createCompositeLook } from '../look/composite.ts'
import { createLayerLook } from '../look/layer.ts'
import type { KeyedMedia } from '../protocol.ts'
import type { FontStore } from '../text/fonts.ts'
import { createTextLayers, type TextLayers } from '../text/index.ts'
import { EFFECT_FLOATS, writeEffect } from './effect.ts'
import type { ComposeFrame, Layer, MainLayer } from './layers.ts'
import { createPipelines } from './pipelines.ts'
import { FRAMING_FLOATS, writeFraming, writeOverlay } from './placement.ts'
import {
  createStabilizations,
  STABILIZE_FLOATS,
  STABILIZE_OFFSET,
  writeStabilization,
} from './stabilization.ts'
import { createTargets } from './targets.ts'
import { TRANSITION_FLOATS, writeTransition } from './transition.ts'

const BLEND_MODES: Record<BlendMode, number> = {
  normal: 0,
  multiply: 1,
  screen: 2,
  overlay: 3,
  lighten: 4,
  darken: 5,
}

const FILLED: GPURenderPassColorAttachment['loadOp'] = 'clear'

type Look = Pick<
  EngineTimeline,
  'background' | 'canvas' | 'segments' | 'overlays' | 'filters'
> &
  Partial<Pick<EngineTimeline, 'texts'>>

export type Compositor = Awaited<ReturnType<typeof createCompositor>>

export const createCompositor = async (
  device: GPUDevice,
  format: GPUTextureFormat
) => {
  const look = createLayerLook(device)
  const [pipelines, compositeLook] = await Promise.all([
    createPipelines(device, format, look.layout),
    createCompositeLook(device, format),
  ])
  const targets = createTargets(device, pipelines, format, look)
  const scratch = new Float32Array(FRAMING_FLOATS)
  const stabilizeFloats = scratch.subarray(
    STABILIZE_OFFSET,
    STABILIZE_OFFSET + STABILIZE_FLOATS
  )
  const stabilizations = createStabilizations()
  const correction = { tx: 0, ty: 0, rotation: 0, scale: 1 }
  const transform = { x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 }
  const size = { width: 1, height: 1 }
  const background = { r: 0, g: 0, b: 0, a: 1 }
  const black = { r: 0, g: 0, b: 0, a: 1 }
  const view = { x: 0, y: 0, width: 1, height: 1 }
  let texts: TextLayers | undefined
  let timelineTexts: EngineTimeline['texts'] | undefined
  let preparedTimeUs = -1
  let outputWidth = 0
  let outputHeight = 0
  let blurAmount = -1
  let projectAspect = 1
  let external: GPUExternalTextureDescriptor | undefined
  const externalEntry: GPUBindGroupEntry = {
    binding: 0,
    resource: targets.dummyView,
  }
  const externalGroup: GPUBindGroupDescriptor = {
    layout: pipelines.layouts.video,
    entries: [externalEntry],
  }
  const canvasAttachment: GPURenderPassColorAttachment = {
    view: targets.dummyView,
    clearValue: background,
    loadOp: FILLED,
    storeOp: 'store',
  }
  const canvasPass = { colorAttachments: [canvasAttachment] }
  const commands: GPUCommandBuffer[] = []
  const groups: (GPUBindGroup | undefined)[] = [undefined, undefined]
  const effects: (EffectKind | null)[] = [null, null]

  const externalGroupOf = (frame: VideoFrame) => {
    external ??= { source: frame }
    external.source = frame
    externalEntry.resource = device.importExternalTexture(external)
    const group = device.createBindGroup(externalGroup)
    externalEntry.resource = targets.dummyView
    return group
  }

  const sourceGroup = (picture: Layer) =>
    picture.kind === 'image' ? picture.group : externalGroupOf(picture.frame!)

  const writeUniforms = (region: number, floats: number) =>
    device.queue.writeBuffer(targets.uniforms, region * 256, scratch, 0, floats)

  const prepareMain = (
    encoder: GPUCommandEncoder,
    slot: number,
    layer: MainLayer,
    timeUs: number
  ) => {
    const picture = layer.picture
    const segment = layer.segment
    if (!picture || !segment || (picture.kind === 'video' && !picture.frame))
      return false
    writeTransformAt(segment, timeUs - segment.startUs, transform)
    const covers = writeFraming(
      scratch,
      size,
      picture.aspect,
      segment,
      transform
    )
    const opaque =
      picture.kind === 'video' && picture.frame!.format?.endsWith('A') === false
    const blurred =
      blurAmount >= 0 && (!covers || !opaque || segment.mask !== null)
    scratch[15] = picture.kind === 'video' ? picture.rotation : 0
    writeStabilization(
      scratch,
      stabilizations.get(segment.stabilize?.uri),
      picture.kind === 'video' ? picture.frame!.timestamp : segment.inUs,
      picture.aspect,
      correction
    )
    scratch[16] = background.r
    scratch[17] = background.g
    scratch[18] = background.b
    scratch[19] = blurred ? 1 : 0
    writeUniforms(slot, FRAMING_FLOATS)
    const group = sourceGroup(picture)
    groups[slot] = group
    if (blurred)
      targets.blurBackdrop(
        encoder,
        slot,
        picture,
        group,
        blurAmount,
        segment,
        stabilizeFloats
      )
    targets.useBlur(slot, blurred)
    return true
  }

  const drawMain = (
    pass: GPURenderPassEncoder,
    slot: number,
    layer: MainLayer
  ) => {
    pass.setPipeline(pipelines.framing[layer.picture!.kind])
    pass.setBindGroup(0, groups[slot])
    pass.setBindGroup(1, targets.framingGroup(slot))
    look.bind(pass, layer.segment)
    pass.draw(3)
  }

  // A clip with an effect is framed into a canvas-sized texture first; the effect pass then draws it where the framing would have (ADR 10).
  const prepareEffect = (
    encoder: GPUCommandEncoder,
    slot: number,
    layer: MainLayer,
    timeUs: number,
    clear: GPUColorDict
  ) => {
    const segment = layer.segment!
    const kind = segment.effect?.kind ?? null
    effects[slot] = kind
    if (!kind) return
    targets.reserveEffect(size.width, size.height)
    writeEffect(scratch, segment, timeUs, size.width, size.height)
    writeUniforms(targets.effectRegion(slot), EFFECT_FLOATS)
    const pass = encoder.beginRenderPass(targets.effectPass(clear))
    drawMain(pass, slot, layer)
    pass.end()
  }

  const drawClip = (
    pass: GPURenderPassEncoder,
    slot: number,
    layer: MainLayer
  ) => {
    const kind = effects[slot]
    if (!kind) return drawMain(pass, slot, layer)
    pass.setPipeline(pipelines.effect(kind))
    pass.setBindGroup(0, targets.effectGroup(slot))
    pass.draw(3)
  }

  const beginCanvas = (encoder: GPUCommandEncoder, loadOp: GPULoadOp) => {
    canvasAttachment.loadOp = loadOp
    const pass = encoder.beginRenderPass(canvasPass)
    pass.setViewport(view.x, view.y, view.width, view.height, 0, 1)
    return pass
  }

  const drawOverlays = (
    encoder: GPUCommandEncoder,
    first: GPURenderPassEncoder,
    frame: ComposeFrame,
    target: GPUTexture
  ) => {
    let pass = first
    targets.reserveOverlays(frame.overlayCount)
    for (let index = 0; index < frame.overlayCount; index++)
      if (frame.overlays[index]!.overlay?.blend !== 'normal') {
        targets.reserveBackdrop(target)
        break
      }
    for (let index = 0; index < frame.overlayCount; index++) {
      const layer = frame.overlays[index]!
      const picture = layer.picture
      const overlay = layer.overlay
      if (!picture || !overlay || (picture.kind === 'video' && !picture.frame))
        continue
      writeTransformAt(overlay, frame.timeUs - overlay.startUs, transform)
      writeOverlay(scratch, size, picture.aspect, transform)
      scratch[11] = picture.kind === 'video' ? picture.rotation : 0
      scratch[12] = BLEND_MODES[overlay.blend]
      scratch[13] = overlay.cutout?.feather ?? 0
      device.queue.writeBuffer(
        targets.overlayUniforms(),
        index * 256,
        scratch,
        0,
        16
      )
      const blended = overlay.blend !== 'normal'
      if (blended) {
        pass.end()
        targets.copyBackdrop(encoder, target)
        pass = beginCanvas(encoder, 'load')
      }
      pass.setPipeline(
        layer.matte
          ? pipelines.cutout(picture.kind, blended)
          : (blended ? pipelines.blended : pipelines.overlay)[picture.kind]
      )
      pass.setBindGroup(0, sourceGroup(picture))
      pass.setBindGroup(1, targets.overlayGroup(index))
      look.bind(pass, overlay)
      if (layer.matte) pass.setBindGroup(3, externalGroupOf(layer.matte))
      pass.draw(4)
    }
    return pass
  }

  const prepareTexts = (timeUs: number, width: number, height: number) => {
    if (
      preparedTimeUs === timeUs &&
      outputWidth === width &&
      outputHeight === height
    )
      return false
    preparedTimeUs = timeUs
    outputWidth = width
    outputHeight = height
    size.width = Math.min(width, height * projectAspect)
    size.height = Math.min(height, width / projectAspect)
    view.width = size.width
    view.height = size.height
    view.x = (width - size.width) / 2
    view.y = (height - size.height) / 2
    return texts?.update(timeUs, view) ?? false
  }

  return {
    imageLayout: pipelines.layouts.image,
    configure(
      this: void,
      timeline: Look,
      resolve: (uri: string) => KeyedMedia = (uri) => ({
        key: uri,
        media: uri,
      }),
      wake?: () => void,
      signal?: AbortSignal
    ) {
      const rgb =
        timeline.background.kind === 'color'
          ? Number.parseInt(timeline.background.color.slice(1), 16)
          : 0
      background.r = (rgb >> 16) / 255
      background.g = ((rgb >> 8) & 255) / 255
      background.b = (rgb & 255) / 255
      blurAmount =
        timeline.background.kind === 'blur'
          ? Math.min(1, Math.max(0, timeline.background.amount))
          : -1
      projectAspect = timeline.canvas.width / timeline.canvas.height
      timelineTexts = timeline.texts
      texts?.setTexts(timelineTexts ?? [])
      preparedTimeUs = -1
      compositeLook.configure(timeline.filters)
      return Promise.all([
        look.configure(timeline, resolve, wake, signal),
        stabilizations.configure(timeline.segments, wake, signal),
      ])
    },
    prepareLook: look.prepare,
    prepareTexts,
    refreshFonts(this: void) {
      texts?.refresh()
      preparedTimeUs = -1
    },
    setTextFonts(this: void, fonts: FontStore) {
      texts = createTextLayers(device, format, fonts)
      if (timelineTexts) texts.setTexts(timelineTexts)
      preparedTimeUs = -1
    },
    takeMissingFonts: () => texts?.takeMissing(),
    textBytes: () => texts?.bytes ?? 0,
    selectFilters: compositeLook.select,
    draw(output: GPUTexture, frame: ComposeFrame) {
      compositeLook.select(frame.timeUs)
      const target = compositeLook.target(output)
      prepareTexts(frame.timeUs, output.width, output.height)
      canvasAttachment.view = compositeLook.targetView(target)
      const encoder = device.createCommandEncoder()
      const transitioning = frame.mainCount === 2 && frame.transition !== null
      if (transitioning) targets.reserveFramed(size.width, size.height)
      const fallback = blurAmount >= 0 ? black : background
      let drawable = false
      for (let slot = 0; slot < frame.mainCount; slot++) {
        const layer = frame.main[slot]!
        drawable = prepareMain(encoder, slot, layer, frame.timeUs)
        effects[slot] = null
        if (drawable)
          prepareEffect(encoder, slot, layer, frame.timeUs, fallback)
        if (!transitioning) continue
        const pass = encoder.beginRenderPass(targets.framedPass(slot, fallback))
        if (drawable) drawClip(pass, slot, layer)
        pass.end()
      }
      if (transitioning) {
        writeTransition(
          scratch,
          frame.transition!,
          frame.progress,
          projectAspect
        )
        writeUniforms(targets.transitionRegion, TRANSITION_FLOATS)
      }
      canvasAttachment.clearValue = fallback
      let pass = beginCanvas(encoder, 'clear')
      if (transitioning) {
        pass.setPipeline(pipelines.transition)
        pass.setBindGroup(0, targets.transitionGroup())
        pass.draw(3)
      }
      if (!transitioning && drawable && frame.mainCount > 0)
        drawClip(pass, frame.mainCount - 1, frame.main[frame.mainCount - 1]!)
      pass = drawOverlays(encoder, pass, frame, target)
      if (target !== output) {
        pass.end()
        pass = compositeLook.beginOutput(encoder, output)
      }
      texts?.encode(pass, view)
      pass.end()
      commands[0] = encoder.finish()
      device.queue.submit(commands)
      commands.length = 0
      groups.fill(undefined)
      canvasAttachment.view = targets.dummyView
    },
    dispose() {
      targets.dispose()
      look.dispose()
      compositeLook.dispose()
      texts?.dispose()
    },
  }
}
