import {
  type Asset,
  insertFreezeFrame,
  type PlacedClip,
  type Project,
  sourceTimeUs,
} from '@trimo/core'
import { readFile, removeFile, writeFile } from '@/storage/opfs'

export const freezeFrameAt = async (
  project: Project,
  clip: PlacedClip,
  timeUs: number
) => {
  const source = project.assets[clip.assetId]
  const file = source?.kind === 'video' ? await readFile(source.uri) : null
  if (!source || !file) return null
  const longSide = Math.max(project.canvas.width, project.canvas.height)
  const scale = Math.min(1, longSide / Math.max(source.width, source.height, 1))
  const offsetUs = Math.min(
    Math.max(timeUs - clip.startUs, 0),
    clip.endUs - clip.startUs - 1
  )
  const frame = await stillFrame(
    file,
    sourceTimeUs(clip, offsetUs),
    Math.round(source.width * scale)
  )
  if (!frame) return null
  const id = crypto.randomUUID()
  const still: Asset = {
    id,
    uri: `media/${id}.jpg`,
    kind: 'image',
    durationUs: 0,
    width: frame.width,
    height: frame.height,
  }
  const written = await writeFile(still.uri, frame.blob).then(
    () => true,
    () => removeFile(still.uri).then(() => false)
  )
  if (!written) return null
  return (current: Project) =>
    insertFreezeFrame(current, timeUs, still, {
      clipId: crypto.randomUUID(),
      splitId: crypto.randomUUID(),
    })
}

const stillFrame = async (file: Blob, atUs: number, width: number) => {
  const { ALL_FORMATS, BlobSource, CanvasSink, Input } =
    await import('mediabunny')
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) return null
    const sink = new CanvasSink(track, { width, poolSize: 1 })
    const first = await track.getFirstTimestamp()
    const canvas = (await sink.getCanvas(Math.max(first, atUs / 1_000_000)))
      ?.canvas
    if (!canvas) return null
    return {
      width: canvas.width,
      height: canvas.height,
      blob: await toJpeg(canvas),
    }
  } finally {
    input.dispose()
  }
}

const toJpeg = (canvas: HTMLCanvasElement | OffscreenCanvas) =>
  canvas instanceof OffscreenCanvas
    ? canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 })
    : new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('No frame'))),
          'image/jpeg',
          0.92
        )
      )
