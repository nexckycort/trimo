import { gifMaxDurationUs } from '@trimo/core'
import { compose } from './composition.ts'
import { createGifEncoder } from './gif/encoder.ts'
import { i420ToRgba } from './gif/rgba.ts'
import type { ExportJob } from './protocol.ts'
import { resolveRange } from './range.ts'

type GifPicture = { width: number; height: number; framerate: number }

export async function writeGif(
  job: ExportJob,
  handle: FileSystemFileHandle,
  picture: GifPicture,
  signal: AbortSignal,
  progress: (timeUs: number, durationUs: number) => void
) {
  const range = resolveRange(job.timeline.durationUs, job.range)
  const duration = range.endUs - range.startUs
  if (
    duration >
    gifMaxDurationUs(job.timeline.canvas, {
      width: picture.width,
      fps: picture.framerate,
    })
  )
    throw new RangeError('This GIF is too long for its size and frame rate')
  const encoder = createGifEncoder(
    picture.width,
    picture.height,
    picture.framerate
  )
  const rgba = new Uint8ClampedArray(picture.width * picture.height * 4)
  let planes: Uint8Array | undefined
  await compose(
    job.timeline,
    job.sources,
    { codec: 'avc1.640028', bitrate: 1, ...picture },
    signal,
    async (frame) => {
      planes ??= new Uint8Array(frame.allocationSize())
      await frame.copyTo(planes)
      i420ToRgba(planes, picture.width, picture.height, rgba)
      encoder.addFrame(rgba)
      progress(frame.timestamp + (frame.duration ?? 0), duration)
    },
    range
  )
  signal.throwIfAborted()
  const access = await handle.createSyncAccessHandle()
  try {
    access.truncate(0)
    let at = 0
    encoder.finish((chunk) => {
      if (access.write(chunk, { at }) !== chunk.length)
        throw new Error('Could not write export to storage')
      at += chunk.length
    })
    access.flush()
  } finally {
    access.close()
  }
}
