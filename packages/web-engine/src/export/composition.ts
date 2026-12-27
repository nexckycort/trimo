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
import { createFontStore, timelineFontIds } from '../text/fonts.ts'
import type { ExportSources } from './protocol.ts'
import { resolveRange, type ExportRange } from './range.ts'
import { openMatteReader, openReader, type Reader } from './readers.ts'
import { frameCount, frameTimeUs, frameTiming } from './timing.ts'
import { createYuvFrames, type YuvFrames } from './yuv.ts'

const YUV_QUEUE = 3

export async function compose(
  timeline: EngineTimeline,
  sources: ExportSources,
  config: VideoEncoderConfig,
  signal: AbortSignal,
  encode: (frame: VideoFrame, keyFrame: boolean) => Promise<void>,
  requestedRange?: ExportRange,
  countFrames = frameCount
) {
  const fps = config.framerate!
  const gop = Math.max(1, Math.round(fps))
  const cuts = planCuts(timeline.segments)
  const transitions = timeline.segments.map((segment) => segment.transition)
  const overlays = planOverlays(timeline.overlays)
  const canvas = new OffscreenCanvas(config.width, config.height)
  const fonts = createFontStore(
    typeof document === 'undefined' ? self.fonts : document.fonts
  )
  await fonts.load(timeline, (uri) => sources[uri])
  signal.throwIfAborted()
  if (timeline.texts.length) {
    for (const id of timelineFontIds(timeline))
      if (!fonts.loaded.has(id)) throw new Error(`Could not load font: ${id}`)
  }
  const renderer = await createRenderer(canvas)
  const lost = new AbortController()
  const interrupted = AbortSignal.any([signal, lost.signal])
  void renderer.lost.then((info) => {
    if (info.reason !== 'destroyed') lost.abort(new Error(info.message))
  })
  const output = createYuvOutput(
    createYuvFrames(
      renderer.device,
      renderer.format,
      config.width,
      config.height
    ),
    encode
  )
  const scene = createScenePlan()
  const frame = createComposeFrame()
  const readers = new Map<
    EngineSegment | EngineOverlay | EngineCutout,
    Reader
  >()
  const pending: Promise<void>[] = []
  const range = resolveRange(timeline.durationUs, requestedRange)
  const duration = range.endUs - range.startUs
  const count = countFrames(duration, fps)
  const sourceFrameTime = (index: number) =>
    range.startUs + frameTimeUs(index, fps)
  const frameOf = (timeUs: number) =>
    Math.min(
      count,
      frameCount(
        Math.max(0, Math.min(timeUs, range.endUs) - range.startUs),
        fps
      )
    )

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
        sourceTimeAt(cut, sourceFrameTime(at))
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
        overlaySourceUs(planned, sourceFrameTime(at))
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
              matteTimeUs(overlay, cutout, sourceFrameTime(at)) ?? 0,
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
    const [missingLut] = await renderer.configure(
      timeline,
      (uri) => ({ key: uri, media: sources[uri] ?? uri }),
      undefined,
      interrupted
    )
    interrupted.throwIfAborted()
    if (missingLut !== undefined)
      throw new Error(`Could not load LUT: ${missingLut}`)
    for (let index = 0; index < count; index++) {
      interrupted.throwIfAborted()
      const timeUs = sourceFrameTime(index)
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
      // oxlint-disable-next-line eslint/no-await-in-loop -- Wait for a free readback slot before drawing.
      await output.ready()
      interrupted.throwIfAborted()
      renderer.draw(frame, output.target)
      nextFrame = index + 1
      readers.forEach(closeFinished)
      // oxlint-disable-next-line eslint/no-await-in-loop -- Bound the frames waiting for the encoder.
      await output.emit(frameTiming(index, fps, duration), index % gop === 0)
    }
    await output.flush()
  } catch (error) {
    lost.abort(error)
    await Promise.allSettled([...pending, output.cancel()])
    throw error
  } finally {
    readers.forEach((open) => open.close())
    output.dispose()
    renderer.dispose()
  }
}

const createYuvOutput = (
  yuv: YuvFrames,
  encode: (frame: VideoFrame, keyFrame: boolean) => Promise<void>
) => {
  const queue: Promise<void>[] = []
  const frames: Promise<VideoFrame>[] = []
  let encoded = Promise.resolve()
  return {
    target: yuv.target,
    ready: yuv.ready,
    async emit(
      timing: { timestamp: number; duration: number },
      keyFrame: boolean
    ) {
      const captured = yuv.capture(timing)
      frames.push(captured)
      encoded = encoded.then(async () => {
        const frame = await captured
        try {
          await encode(frame, keyFrame)
        } finally {
          frame.close()
          void frames.shift()
        }
      })
      void encoded.catch(() => undefined)
      queue.push(encoded)
      if (queue.length >= YUV_QUEUE) await queue.shift()
    },
    flush: () => encoded,
    async cancel() {
      await Promise.allSettled([encoded])
      const left = await Promise.allSettled(frames)
      left.forEach((result) => {
        if (result.status === 'fulfilled') result.value.close()
      })
    },
    dispose: () => yuv.dispose(),
  }
}
