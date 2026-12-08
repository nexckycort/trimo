import type { createLayerLook } from '../look/layer.ts'
import type { LayerLook } from '../look/parameters.ts'
import type { Layer } from './layers.ts'
import type { Pipelines } from './pipelines.ts'
import { TRANSITION_FLOATS } from './transition.ts'

const REGION = 256
const BLUR_LONG_SIDE = 180
const FRAMING_BYTES = 128
const DOWNSAMPLE_BYTES = 48
const TRANSITION_REGION = 8
const EFFECT_REGION = 9
const REGIONS = 11

type Surface = { texture: GPUTexture; view: GPUTextureView }

type BlurSlot = {
  width: number
  height: number
  surfaces: [Surface, Surface]
  inputs: [GPUBindGroup, GPUBindGroup]
  framing: GPUBindGroup
}

export const createTargets = (
  device: GPUDevice,
  pipelines: Pipelines,
  format: GPUTextureFormat,
  look: ReturnType<typeof createLayerLook>
) => {
  const layouts = pipelines.layouts
  const sampler = device.createSampler({
    magFilter: 'linear',
    minFilter: 'linear',
  })
  const uniforms = device.createBuffer({
    size: REGIONS * REGION,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  })
  const scratch = new Float32Array(DOWNSAMPLE_BYTES / 4)
  const surface = (width: number, height: number, usage: number): Surface => {
    const texture = device.createTexture({
      size: [width, height],
      format,
      usage: GPUTextureUsage.TEXTURE_BINDING | usage,
    })
    return { texture, view: texture.createView() }
  }
  const dummy = surface(1, 1, GPUTextureUsage.RENDER_ATTACHMENT)
  const region = (index: number, size: number) => ({
    buffer: uniforms,
    offset: index * REGION,
    size,
  })
  const passGroup = (index: number, size = 16) =>
    device.createBindGroup({
      layout: layouts.pass,
      entries: [
        { binding: 0, resource: sampler },
        { binding: 1, resource: region(index, size) },
      ],
    })
  const imageGroup = (view: GPUTextureView) =>
    device.createBindGroup({
      layout: layouts.image,
      entries: [{ binding: 0, resource: view }],
    })
  const framingGroup = (slot: number, view: GPUTextureView) =>
    device.createBindGroup({
      layout: layouts.textured,
      entries: [
        { binding: 0, resource: sampler },
        { binding: 1, resource: region(slot, FRAMING_BYTES) },
        { binding: 2, resource: view },
      ],
    })
  const downsampleGroups = [
    passGroup(2, DOWNSAMPLE_BYTES),
    passGroup(3, DOWNSAMPLE_BYTES),
  ]
  const blurGroups = [passGroup(4), passGroup(5), passGroup(6), passGroup(7)]
  const plainFraming = [
    framingGroup(0, dummy.view),
    framingGroup(1, dummy.view),
  ]
  const blurSlots: (BlurSlot | undefined)[] = [undefined, undefined]
  const usingBlur = [false, false]
  const attachment = (): GPURenderPassColorAttachment => ({
    view: dummy.view,
    clearValue: { r: 0, g: 0, b: 0, a: 1 },
    loadOp: 'clear',
    storeOp: 'store',
  })
  const blurPasses = [0, 1, 2].map(() => ({ colorAttachments: [attachment()] }))
  const framedPasses = [0, 1].map(() => ({ colorAttachments: [attachment()] }))
  let framed: Surface[] = []
  let effectSource: Surface | undefined
  let effectGroups: GPUBindGroup[] = []
  const effectPass = { colorAttachments: [attachment()] }
  let transition: GPUBindGroup | undefined
  let backdrop: Surface | undefined
  let overlayBuffer: GPUBuffer | undefined
  let overlayGroups: GPUBindGroup[] = []
  const copySource: GPUTexelCopyTextureInfo = { texture: dummy.texture }
  const copyTarget: GPUTexelCopyTextureInfo = { texture: dummy.texture }
  const copySize = { width: 1, height: 1 }

  const reserveBlur = (slot: number, aspect: number) => {
    const width = Math.max(
      2,
      Math.round(aspect >= 1 ? BLUR_LONG_SIDE : BLUR_LONG_SIDE * aspect)
    )
    const height = Math.max(
      2,
      Math.round(aspect >= 1 ? BLUR_LONG_SIDE / aspect : BLUR_LONG_SIDE)
    )
    const current = blurSlots[slot]
    if (current?.width === width && current.height === height) return current
    current?.surfaces.forEach((entry) => entry.texture.destroy())
    const usage = GPUTextureUsage.RENDER_ATTACHMENT
    const surfaces: [Surface, Surface] = [
      surface(width, height, usage),
      surface(width, height, usage),
    ]
    const next: BlurSlot = {
      width,
      height,
      surfaces,
      inputs: [imageGroup(surfaces[0].view), imageGroup(surfaces[1].view)],
      framing: framingGroup(slot, surfaces[0].view),
    }
    blurSlots[slot] = next
    return next
  }

  const runPass = (
    encoder: GPUCommandEncoder,
    index: number,
    view: GPUTextureView,
    pipeline: GPURenderPipeline,
    source: GPUBindGroup,
    group: GPUBindGroup,
    item?: LayerLook
  ) => {
    const descriptor = blurPasses[index]!
    descriptor.colorAttachments[0]!.view = view
    const pass = encoder.beginRenderPass(descriptor)
    pass.setPipeline(pipeline)
    pass.setBindGroup(0, source)
    pass.setBindGroup(1, group)
    if (item) look.bind(pass, item)
    pass.draw(3)
    pass.end()
  }

  const writeRegion = (index: number) =>
    device.queue.writeBuffer(uniforms, index * REGION, scratch)

  const rebuildOverlayGroups = () => {
    const buffer = overlayBuffer
    if (!buffer) return
    overlayGroups = Array.from({ length: buffer.size / REGION }, (_, index) =>
      device.createBindGroup({
        layout: layouts.textured,
        entries: [
          { binding: 0, resource: sampler },
          {
            binding: 1,
            resource: { buffer, offset: index * REGION, size: 64 },
          },
          { binding: 2, resource: (backdrop ?? dummy).view },
        ],
      })
    )
  }

  return {
    uniforms,
    dummyView: dummy.view,
    transitionRegion: TRANSITION_REGION,
    blurBackdrop(
      encoder: GPUCommandEncoder,
      slot: number,
      picture: Layer,
      source: GPUBindGroup,
      amount: number,
      item: LayerLook,
      stabilize: Float32Array
    ) {
      const blur = reserveBlur(slot, picture.aspect)
      const stepTexels = 0.75 + 2.25 * amount
      scratch[0] = 1 / blur.width
      scratch[1] = 1 / blur.height
      scratch[2] = picture.kind === 'video' ? picture.rotation : 0
      scratch.set(stabilize, 4)
      writeRegion(2 + slot)
      scratch[0] = stepTexels / blur.width
      scratch[1] = 0
      writeRegion(4 + 2 * slot)
      scratch[0] = 0
      scratch[1] = stepTexels / blur.height
      writeRegion(5 + 2 * slot)
      const [first, second] = blur.surfaces
      runPass(
        encoder,
        0,
        first.view,
        pipelines.downsample[picture.kind],
        source,
        downsampleGroups[slot]!,
        item
      )
      runPass(
        encoder,
        1,
        second.view,
        pipelines.blur,
        blur.inputs[0],
        blurGroups[2 * slot]!
      )
      runPass(
        encoder,
        2,
        first.view,
        pipelines.blur,
        blur.inputs[1],
        blurGroups[2 * slot + 1]!
      )
    },
    useBlur(slot: number, blurred: boolean) {
      usingBlur[slot] = blurred
    },
    framingGroup: (slot: number) =>
      usingBlur[slot] ? blurSlots[slot]!.framing : plainFraming[slot]!,
    reserveFramed(width: number, height: number) {
      const w = Math.max(1, Math.round(width))
      const h = Math.max(1, Math.round(height))
      if (framed[0]?.texture.width === w && framed[0].texture.height === h)
        return
      framed.forEach((entry) => entry.texture.destroy())
      const usage = GPUTextureUsage.RENDER_ATTACHMENT
      framed = [surface(w, h, usage), surface(w, h, usage)]
      transition = device.createBindGroup({
        layout: layouts.transition,
        entries: [
          { binding: 0, resource: sampler },
          {
            binding: 1,
            resource: region(TRANSITION_REGION, TRANSITION_FLOATS * 4),
          },
          { binding: 2, resource: framed[0]!.view },
          { binding: 3, resource: framed[1]!.view },
        ],
      })
    },
    framedPass(slot: number, clear: GPUColorDict) {
      const descriptor = framedPasses[slot]!
      const target = descriptor.colorAttachments[0]!
      target.view = framed[slot]!.view
      target.clearValue = clear
      return descriptor
    },
    transitionGroup: () => transition!,
    effectRegion: (slot: number) => EFFECT_REGION + slot,
    reserveEffect(width: number, height: number) {
      const w = Math.max(1, Math.round(width))
      const h = Math.max(1, Math.round(height))
      if (
        effectSource?.texture.width === w &&
        effectSource.texture.height === h
      )
        return
      effectSource?.texture.destroy()
      const source = surface(w, h, GPUTextureUsage.RENDER_ATTACHMENT)
      effectSource = source
      effectGroups = [0, 1].map((slot) =>
        device.createBindGroup({
          layout: layouts.textured,
          entries: [
            { binding: 0, resource: sampler },
            { binding: 1, resource: region(EFFECT_REGION + slot, 16) },
            { binding: 2, resource: source.view },
          ],
        })
      )
    },
    effectPass(clear: GPUColorDict) {
      const target = effectPass.colorAttachments[0]!
      target.view = effectSource!.view
      target.clearValue = clear
      return effectPass
    },
    effectGroup: (slot: number) => effectGroups[slot]!,
    reserveOverlays(count: number) {
      if (
        count === 0 ||
        (overlayBuffer && overlayBuffer.size >= count * REGION)
      )
        return
      overlayBuffer?.destroy()
      overlayBuffer = device.createBuffer({
        size: Math.max(4, 2 ** Math.ceil(Math.log2(count))) * REGION,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      })
      rebuildOverlayGroups()
    },
    overlayUniforms: () => overlayBuffer!,
    overlayGroup: (index: number) => overlayGroups[index]!,
    reserveBackdrop(target: GPUTexture) {
      if (
        backdrop?.texture.width === target.width &&
        backdrop.texture.height === target.height
      )
        return
      backdrop?.texture.destroy()
      backdrop = surface(target.width, target.height, GPUTextureUsage.COPY_DST)
      copyTarget.texture = backdrop.texture
      copySize.width = target.width
      copySize.height = target.height
      rebuildOverlayGroups()
    },
    dispose() {
      uniforms.destroy()
      dummy.texture.destroy()
      overlayBuffer?.destroy()
      backdrop?.texture.destroy()
      framed.forEach((entry) => entry.texture.destroy())
      effectSource?.texture.destroy()
      blurSlots.forEach((slot) => {
        slot?.surfaces.forEach((entry) => entry.texture.destroy())
      })
    },
    copyBackdrop(encoder: GPUCommandEncoder, target: GPUTexture) {
      copySource.texture = target
      encoder.copyTextureToTexture(copySource, copyTarget, copySize)
      copySource.texture = dummy.texture
    },
  }
}
