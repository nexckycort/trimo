import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import type {
  MediaJobCommand,
  MediaJobEvent,
  MediaJobRequest,
  MediaSize,
} from './protocol.ts'

declare const self: DedicatedWorkerGlobalScope

export const openMedia = (source: Blob) =>
  new Input({ formats: ALL_FORMATS, source: new BlobSource(source) })

export const mediaJobWorker = (
  run: (
    job: MediaJobRequest,
    report: (progress: number) => void,
    signal: AbortSignal
  ) => Promise<MediaSize>
) => {
  const send = (event: MediaJobEvent) => self.postMessage(event, [])
  const controller = new AbortController()
  self.addEventListener('message', (event: MessageEvent<MediaJobCommand>) => {
    if ('abort' in event.data) {
      controller.abort()
      return
    }
    const task = event.data.cached
      ? cachedSize(event.data.cached, event.data.kind)
      : run(event.data, (progress) => send({ progress }), controller.signal)
    void task.then(
      (size) => send({ size }),
      (error: unknown) =>
        send({ error: error instanceof Error ? error.message : String(error) })
    )
  })
}

const cachedSize = async (file: File, kind: MediaJobRequest['kind']) => {
  if (kind === 'image') {
    const image = await createImageBitmap(file)
    const size = { width: image.width, height: image.height }
    image.close()
    return size
  }
  using input = openMedia(file)
  const track = await input.getPrimaryVideoTrack()
  if (!track) throw new Error('Cached media has no video track')
  return { width: track.displayWidth, height: track.displayHeight }
}
