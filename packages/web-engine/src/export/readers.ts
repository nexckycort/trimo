import {
  ALL_FORMATS,
  BlobSource,
  Input,
  UrlSource,
  type VideoSample,
  VideoSampleSink,
} from 'mediabunny'
import type { ImageLayer, VideoLayer } from '../compose/layers.ts'
import { loadMatteImage } from '../cutout/effect.ts'
import type { Renderer } from '../renderer.ts'

type Media = Blob | string

export type Reader = {
  lastFrame: number
  read: (frame: number) => Promise<VideoLayer | ImageLayer | undefined>
  close: () => void
}

export const openReader = async (
  kind: string,
  media: Media,
  frames: { first: number; last: number; sourceUs: (frame: number) => number },
  renderer: Renderer,
  signal: AbortSignal
): Promise<Reader> =>
  kind === 'image'
    ? imageReader(media, frames.last, renderer, signal)
    : videoReader(media, frames, signal)

export const openMatteReader = async (
  kind: 'video' | 'image',
  media: Media,
  frames: { first: number; last: number; sourceUs: (frame: number) => number },
  signal: AbortSignal
): Promise<Reader> => {
  if (kind === 'video') return videoReader(media, frames, signal)
  const layer: VideoLayer = {
    kind: 'video',
    frame: await loadMatteImage(media, signal),
    aspect: 1,
    rotation: 0,
  }
  return {
    lastFrame: frames.last,
    read: () => Promise.resolve(layer),
    close: () => layer.frame?.close(),
  }
}

const imageReader = async (
  media: Media,
  lastFrame: number,
  renderer: Renderer,
  signal: AbortSignal
): Promise<Reader> => {
  const bitmap = await openImage(media, signal)
  try {
    signal.throwIfAborted()
    const layer = renderer.upload(bitmap)
    return {
      lastFrame,
      read: () => Promise.resolve(layer),
      close: () => layer.texture.destroy(),
    }
  } finally {
    bitmap.close()
  }
}

const videoReader = async (
  media: Media,
  frames: { first: number; last: number; sourceUs: (frame: number) => number },
  signal: AbortSignal
): Promise<Reader> => {
  const input = new Input({
    formats: ALL_FORMATS,
    source:
      typeof media === 'string'
        ? new UrlSource(media, {
            maxCacheSize: 4 * 1024 * 1024,
            getRetryDelay: () => null,
          })
        : new BlobSource(media),
  })
  const dispose = () => input.dispose()
  signal.addEventListener('abort', dispose, { once: true })
  const close = () => {
    signal.removeEventListener('abort', dispose)
    void samples?.return(undefined).catch(() => undefined)
    layer.frame?.close()
    layer.frame = undefined
    dispose()
  }
  let samples: AsyncGenerator<VideoSample | null> | undefined
  const layer: VideoLayer = {
    kind: 'video',
    frame: undefined,
    aspect: 1,
    rotation: 0,
  }
  try {
    signal.throwIfAborted()
    const track = await input.getPrimaryVideoTrack()
    if (!track) throw new Error('Original has no video track')
    layer.aspect = track.displayWidth / track.displayHeight
    layer.rotation = track.rotation
    samples = new VideoSampleSink(track).samplesAtTimestamps(
      (function* () {
        for (let frame = frames.first; frame < frames.last; frame++)
          yield frames.sourceUs(frame) / 1_000_000
      })()
    )
  } catch (error) {
    close()
    throw error
  }
  let next = frames.first
  return {
    lastFrame: frames.last,
    async read(frame) {
      while (next <= frame) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Samples arrive in frame order.
        const result = await samples.next()
        next++
        if (result.done) break
        if (!result.value) continue
        try {
          signal.throwIfAborted()
          const decoded = result.value.toVideoFrame()
          layer.frame?.close()
          layer.frame = decoded
        } finally {
          result.value.close()
        }
      }
      return layer.frame ? layer : undefined
    },
    close,
  }
}

const openImage = async (source: Media, signal: AbortSignal) => {
  if (typeof source !== 'string') return createImageBitmap(source)
  const response = await fetch(source, { signal })
  if (!response.ok)
    throw new Error(`Could not open image (HTTP ${response.status})`)
  return createImageBitmap(await response.blob())
}
