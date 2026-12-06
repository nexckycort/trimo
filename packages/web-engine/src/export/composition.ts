import type { EngineTimeline } from '@trimo/core'
import { createComposeFrame, overlaySlot } from '../compose/layers.ts'
import {
  createScenePlan,
  overlaySourceUs,
  planOverlays,
  planScene,
} from '../compose/scene.ts'
import { createRenderer } from '../renderer.ts'
import { planCuts, sourceTimeAt } from '../scheduling.ts'
import type { ExportSources } from './protocol.ts'
import { openReader, type Reader } from './readers.ts'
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
  const renderer = await createRenderer(canvas)
  const lost = new AbortController()
  const interrupted = AbortSignal.any([signal, lost.signal])
  void renderer.lost.then((info) => {
    if (info.reason !== 'destroyed') lost.abort(new Error(info.message))
  })
  const scene = createScenePlan()
  const frame = createComposeFrame()
  const readers = new Map<string, Reader>()
  const count = frameCount(timeline.durationUs, fps)
  const frameOf = (timeUs: number) =>
    Math.min(count, frameCount(Math.min(timeUs, timeline.durationUs), fps))

  const reader = async (
    key: string,
    item: { kind: string; uri: string },
    endUs: number,
    index: number,
    sourceUs: (frameIndex: number) => number
  ) => {
    const open = readers.get(key)
    if (open) return open
    const opened = await openReader(
      item.kind,
      sources[item.uri] ?? item.uri,
      { first: index, last: frameOf(endUs), sourceUs },
      renderer,
      interrupted
    )
    readers.set(key, opened)
    return opened
  }

  try {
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
      // oxlint-disable-next-line eslint/no-await-in-loop -- Compose frames in order.
      await Promise.all([
        ...scene.main.slice(0, scene.mainCount).map(async (cutIndex, slot) => {
          const cut = cuts[cutIndex]!
          const segment = timeline.segments[cutIndex]!
          const open = await reader(
            `main:${cutIndex}`,
            segment,
            cut.endUs,
            index,
            (at) => sourceTimeAt(cut, frameTimeUs(at, fps))
          )
          frame.main[slot]!.segment = segment
          frame.main[slot]!.picture = await open.read(index)
        }),
        ...scene.overlays
          .slice(0, scene.overlayCount)
          .map(async (overlayIndex, slot) => {
            const planned = overlays[overlayIndex]!
            const overlay = timeline.overlays[overlayIndex]!
            const open = await reader(
              `overlay:${overlayIndex}`,
              overlay,
              planned.endUs,
              index,
              (at) => overlaySourceUs(planned, frameTimeUs(at, fps))
            )
            const layer = overlaySlot(frame, slot)
            layer.overlay = overlay
            layer.picture = await open.read(index)
          }),
      ])
      interrupted.throwIfAborted()
      renderer.draw(frame)
      readers.forEach((open, key) => {
        if (open.lastFrame > index + 1) return
        open.close()
        readers.delete(key)
      })
      // oxlint-disable-next-line eslint/no-await-in-loop -- Encode composition frames in order.
      await emit(canvas, index, fps, timeline.durationUs, encode)
    }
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
