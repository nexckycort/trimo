import type { Asset } from '@trimo/core'
import { registerHevc } from '@trimo/web-engine'
import { readFile } from '@/storage/opfs'

const WIDTH = 96
const HEIGHT = 54

const cache = new Map<string, string>()

export const binThumbnail = async (asset: Asset): Promise<string | null> => {
  const cached = cache.get(asset.id)
  if (cached) return cached
  const source = await readFile(asset.uri)
  if (!source) return null
  const url =
    asset.kind === 'image'
      ? await imageThumbnail(source)
      : asset.kind === 'video'
        ? await videoThumbnail(source)
        : null
  if (url) cache.set(asset.id, url)
  return url
}

const imageThumbnail = async (source: Blob) => {
  const bitmap = await createImageBitmap(source)
  try {
    return await draw(bitmap, bitmap.width, bitmap.height)
  } finally {
    bitmap.close()
  }
}

const videoThumbnail = async (source: Blob) => {
  const { ALL_FORMATS, BlobSource, CanvasSink, Input } =
    await import('mediabunny')
  await registerHevc()
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(source),
  })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) return null
    const sink = new CanvasSink(track, { width: WIDTH, poolSize: 1 })
    const first = await track.getFirstTimestamp()
    const frame = await sink.getCanvas(Math.max(first, 0))
    return frame ? await draw(frame.canvas, WIDTH, frame.canvas.height) : null
  } finally {
    input.dispose()
  }
}

const draw = async (
  source: ImageBitmap | HTMLCanvasElement | OffscreenCanvas,
  width: number,
  height: number
) => {
  const canvas = new OffscreenCanvas(WIDTH, HEIGHT)
  const context = canvas.getContext('2d')
  if (!context) return null
  const scale = Math.max(WIDTH / width, HEIGHT / height)
  context.drawImage(
    source,
    (WIDTH - width * scale) / 2,
    (HEIGHT - height * scale) / 2,
    width * scale,
    height * scale
  )
  return toDataUrl(
    await canvas.convertToBlob({ type: 'image/webp', quality: 0.7 })
  )
}

const toDataUrl = (blob: Blob) =>
  new Promise<string | null>((resolve) => {
    const reader = new FileReader()
    reader.addEventListener('load', () =>
      resolve(typeof reader.result === 'string' ? reader.result : null)
    )
    reader.addEventListener('error', () => resolve(null))
    reader.readAsDataURL(blob)
  })
