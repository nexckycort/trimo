import {
  type Asset,
  type PlacedClip,
  type Project,
  sourceTimeUs,
  US_PER_SECOND,
} from '@trimo/core'
import { readFile, removeFile, writeFile } from '@/storage/opfs'
import type { FrameRequest, FrameResult } from './freeze-frame.worker'

export const freezeFrameAt = async (
  project: Project,
  clip: PlacedClip,
  timeUs: number
): Promise<Asset | null> => {
  const source = project.assets[clip.assetId]
  if (source?.kind === 'image') return source
  if (source?.kind !== 'video') return null
  const file = await readFile(source.uri)
  if (!file) return null
  const longSide = Math.max(project.canvas.width, project.canvas.height)
  const scale = Math.min(1, longSide / Math.max(source.width, source.height, 1))
  const atUs = Math.min(
    clip.outUs - 1,
    sourceTimeUs(clip, timeUs - clip.startUs)
  )
  const frame = await stillFrame({
    file,
    atSeconds: atUs / US_PER_SECOND,
    width: Math.max(1, Math.round(source.width * scale)),
  })
  if (!frame) return null
  const id = crypto.randomUUID()
  const uri = `media/${id}.jpg`
  return writeFile(uri, frame.blob).then(
    (): Asset => ({
      id,
      uri,
      kind: 'image',
      durationUs: 0,
      width: frame.width,
      height: frame.height,
    }),
    () => removeFile(uri).then(() => null)
  )
}

const stillFrame = (request: FrameRequest) =>
  new Promise<FrameResult | null>((resolve) => {
    const worker = new Worker(
      new URL('./freeze-frame.worker.ts', import.meta.url),
      { type: 'module' }
    )
    const finish = (frame: FrameResult | null) => {
      worker.terminate()
      resolve(frame)
    }
    worker.addEventListener(
      'message',
      (event: MessageEvent<FrameResult | null>) => finish(event.data)
    )
    worker.addEventListener('error', () => finish(null))
    worker.postMessage(request, [])
  })
