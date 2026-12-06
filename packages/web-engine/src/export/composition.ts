import type { EngineTimeline } from '@trimo/core'
import {
  ALL_FORMATS,
  BlobSource,
  Input,
  UrlSource,
  VideoSampleSink,
} from 'mediabunny'
import { createRenderer, type Layer, type VideoLayer } from '../renderer.ts'
import { cutIndexAt, planCuts, sourceTimeAt } from '../scheduling.ts'
import type { ExportSources } from './protocol.ts'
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
  const canvas = new OffscreenCanvas(config.width, config.height)
  const renderer = await createRenderer(canvas)
  const lost = new AbortController()
  const interrupted = AbortSignal.any([signal, lost.signal])
  void renderer.lost.then((info) => {
    if (info.reason !== 'destroyed') lost.abort(new Error(info.message))
  })
  const paint = async (
    index: number,
    item?: EngineTimeline['segments'][number],
    layer?: Layer
  ) => {
    try {
      interrupted.throwIfAborted()
      renderer.draw(layer, item, frameTimeUs(index, fps))
    } finally {
      if (layer?.kind === 'video') {
        layer.frame?.close()
        layer.frame = undefined
      }
    }
    const output = new VideoFrame(
      canvas,
      frameTiming(index, fps, timeline.durationUs)
    )
    try {
      await encode(output, index % Math.max(1, Math.round(fps)) === 0)
    } finally {
      output.close()
    }
  }

  try {
    await renderer.configure(
      timeline,
      (uri) => ({ key: uri, media: sources[uri] ?? uri }),
      undefined,
      interrupted
    )
    interrupted.throwIfAborted()
    const count = frameCount(timeline.durationUs, fps)
    let index = 0
    while (index < count) {
      const cutIndex = cutIndexAt(cuts, frameTimeUs(index, fps))
      const cut = cuts[cutIndex]
      if (!cut) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Play composition frames in order.
        await paint(index++)
        continue
      }
      const end = Math.min(
        cut.endUs,
        cuts[cutIndex + 1]?.startUs ?? timeline.durationUs
      )
      const last = Math.min(count, frameCount(end, fps))
      const source = sources[cut.uri] ?? cut.uri
      const item = timeline.segments[cutIndex]
      if (cut.kind === 'image') {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Decode the image for the current cut only.
        const image = await openImage(source, interrupted).then((bitmap) => {
          try {
            interrupted.throwIfAborted()
            return renderer.upload(bitmap)
          } finally {
            bitmap.close()
          }
        })
        try {
          while (index < last) {
            // oxlint-disable-next-line eslint/no-await-in-loop -- Snapshot the canvas before advancing the frame.
            await paint(index++, item, image)
          }
        } finally {
          image.texture.destroy()
        }
        continue
      }
      const input = new Input({
        formats: ALL_FORMATS,
        source:
          typeof source === 'string'
            ? new UrlSource(source, {
                maxCacheSize: 4 * 1024 * 1024,
                getRetryDelay: () => null,
              })
            : new BlobSource(source),
      })
      const dispose = () => input.dispose()
      interrupted.addEventListener('abort', dispose, { once: true })
      try {
        interrupted.throwIfAborted()
        // oxlint-disable-next-line eslint/no-await-in-loop -- Keep one video input open at a time.
        const track = await input.getPrimaryVideoTrack()
        if (!track) throw new Error(`Original has no video track: ${cut.uri}`)
        const sink = new VideoSampleSink(track)
        const times = function* (first: number) {
          for (let at = first; at < last; at++)
            yield sourceTimeAt(cut, frameTimeUs(at, fps)) / 1_000_000
        }
        const video: VideoLayer = {
          kind: 'video',
          aspect: track.displayWidth / track.displayHeight,
          rotation: track.rotation,
          frame: undefined,
        }
        // oxlint-disable-next-line eslint/no-await-in-loop -- Keep the encoder from queuing an entire cut.
        for await (const sample of sink.samplesAtTimestamps(times(index))) {
          try {
            video.frame = sample?.toVideoFrame()
          } finally {
            sample?.close()
          }
          await paint(index++, item, video)
        }
      } finally {
        interrupted.removeEventListener('abort', dispose)
        dispose()
      }
    }
  } finally {
    renderer.dispose()
  }
}

async function openImage(source: Blob | string, signal: AbortSignal) {
  if (typeof source !== 'string') return createImageBitmap(source)
  const response = await fetch(source, { signal })
  if (!response.ok)
    throw new Error(`Could not open image (HTTP ${response.status})`)
  return createImageBitmap(await response.blob())
}
