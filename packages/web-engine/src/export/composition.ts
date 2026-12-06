import type {
  EngineCutout,
  EngineOverlay,
  EngineSegment,
  EngineTimeline,
} from '@trimo/core'
import { createComposeFrame, overlaySlot } from '../compose/layers.ts'
import {
  createScenePlan,
  overlaySourceUs,
  planOverlays,
  planScene,
} from '../compose/scene.ts'
import { matteTimeUs } from '../cutout/time.ts'
import { createRenderer } from '../renderer.ts'
import { planCuts, sourceTimeAt } from '../scheduling.ts'
import { loadTextFonts } from '../text/fonts.ts'
import type { ExportSources } from './protocol.ts'
import { openMatteReader, openReader, type Reader } from './readers.ts'
import { frameCount, frameTimeUs, frameTiming } from './timing.ts'

export async function compose(
  timeline: EngineTimeline,
  sources: ExportSources,
  config: VideoEncoderConfig,
  signal: AbortSignal,
  encode: (frame: VideoFrame, keyFrame: boolean) => Promise<void>
) {
  const fps = config.framerate!
  const cuts = planCuts(timeline.segments)
  const transitions = timeline.segments.map((segment) => segment.transition)
  const overlays = planOverlays(timeline.overlays)
  const canvas = new OffscreenCanvas(config.width, config.height)
  const fonts = await loadTextFonts(
    typeof document === 'undefined' ? self.fonts : document.fonts
  )
  signal.throwIfAborted()
  const renderer = await createRenderer(canvas)
  const lost = new AbortController()
  const interrupted = AbortSignal.any([signal, lost.signal])
  void renderer.lost.then((info) => {
    if (info.reason !== 'destroyed') lost.abort(new Error(info.message))
  })
  const scene = createScenePlan()
  const frame = createComposeFrame()
  const readers = new Map<
    EngineSegment | EngineOverlay | EngineCutout,
    Reader
  >()
  const pending: Promise<void>[] = []
  const count = frameCount(timeline.durationUs, fps)
  const frameOf = (timeUs: number) =>
    Math.min(count, frameCount(Math.min(timeUs, timeline.durationUs), fps))

  const reader = async (
    item: EngineSegment | EngineOverlay,
    endUs: number,
    index: number,
    sourceUs: (frameIndex: number) => number
  ) => {
    const opened = await openReader(
      item.kind,
      sources[item.uri] ?? item.uri,
      { first: index, last: frameOf(endUs), sourceUs },
      renderer,
      interrupted
    )
    readers.set(item, opened)
    return opened
  }

  const readMain = async (cutIndex: number, slot: number, index: number) => {
    const segment = timeline.segments[cutIndex]!
    const cut = cuts[cutIndex]!
    const open =
      readers.get(segment) ??
      (await reader(segment, cut.endUs, index, (at) =>
        sourceTimeAt(cut, frameTimeUs(at, fps))
      ))
    const layer = frame.main[slot]!
    layer.segment = segment
    layer.picture = await open.read(index)
  }
  const readOverlay = async (
    overlayIndex: number,
    slot: number,
    index: number
  ) => {
    const overlay = timeline.overlays[overlayIndex]!
    const planned = overlays[overlayIndex]!
    const open =
      readers.get(overlay) ??
      (await reader(overlay, planned.endUs, index, (at) =>
        overlaySourceUs(planned, frameTimeUs(at, fps))
      ))
    const cutout = overlay.cutout
    const matte =
      cutout &&
      (readers.get(cutout) ??
        (await openMatteReader(
          cutout.kind,
          sources[cutout.uri] ?? cutout.uri,
          {
            first: index,
            last: frameOf(planned.endUs),
            sourceUs: (at) =>
              matteTimeUs(overlay, cutout, frameTimeUs(at, fps)) ?? 0,
          },
          interrupted
        ).then((opened) => {
          readers.set(cutout, opened)
          return opened
        })))
    const layer = overlaySlot(frame, slot)
    layer.overlay = overlay
    layer.picture = await open.read(index)
    const matteLayer = await matte?.read(index)
    layer.matte = matteLayer?.kind === 'video' ? matteLayer.frame : undefined
  }
  let nextFrame = 0
  const closeFinished = (
    open: Reader,
    item: EngineSegment | EngineOverlay | EngineCutout
  ) => {
    if (open.lastFrame > nextFrame) return
    open.close()
    readers.delete(item)
  }

  try {
    renderer.setTextFonts(fonts)
    await renderer.configure(
      timeline,
      (uri) => ({ key: uri, media: sources[uri] ?? uri }),
      undefined,
      interrupted
    )
    interrupted.throwIfAborted()
    for (let index = 0; index < count; index++) {
      interrupted.throwIfAborted()
      const timeUs = frameTimeUs(index, fps)
      planScene(scene, cuts, transitions, overlays, timeUs)
      frame.timeUs = timeUs
      frame.mainCount = scene.mainCount
      frame.transition = scene.transition
      frame.progress = scene.progress
      frame.overlayCount = scene.overlayCount
      for (let slot = 0; slot < scene.mainCount; slot++)
        pending.push(readMain(scene.main[slot]!, slot, index))
      for (let slot = 0; slot < scene.overlayCount; slot++)
        pending.push(readOverlay(scene.overlays[slot]!, slot, index))
      // oxlint-disable-next-line eslint/no-await-in-loop -- Compose frames in order.
      await Promise.all(pending)
      pending.length = 0
      interrupted.throwIfAborted()
      renderer.draw(frame)
      nextFrame = index + 1
      readers.forEach(closeFinished)
      // oxlint-disable-next-line eslint/no-await-in-loop -- Encode composition frames in order.
      await emit(canvas, index, fps, timeline.durationUs, encode)
    }
  } catch (error) {
    lost.abort(error)
    await Promise.allSettled(pending)
    throw error
  } finally {
    readers.forEach((open) => open.close())
    renderer.dispose()
  }
}

const emit = async (
  canvas: OffscreenCanvas,
  index: number,
  fps: number,
  durationUs: number,
  encode: (frame: VideoFrame, keyFrame: boolean) => Promise<void>
) => {
  const output = new VideoFrame(canvas, frameTiming(index, fps, durationUs))
  try {
    await encode(output, index % Math.max(1, Math.round(fps)) === 0)
  } finally {
    output.close()
  }
}
