import type { Asset } from '@trimo/core'
import type { VisualizerStyle } from '../visualizer/style.ts'
import type { MediaRange, planMedia } from './plan.ts'
import type {
  MediaJobCommand,
  MediaJobEvent,
  MediaJobRequest,
  MediaSize,
} from './protocol.ts'
import { withMediaJob } from './queue.ts'

export type MediaJobOptions = MediaRange & {
  source: Blob
  style?: VisualizerStyle
  signal?: AbortSignal
  onProgress?: (progress: number) => void
}

export const existingFile = async (
  directory: FileSystemDirectoryHandle,
  name: string
) => {
  const handle = await directory.getFileHandle(name).catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'NotFoundError')
      return null
    throw error
  })
  const file = await handle?.getFile()
  return file?.size ? file : undefined
}

export const runMediaJob = (
  plan: ReturnType<typeof planMedia>,
  options: MediaJobOptions,
  start: () => Worker,
  source: () => Promise<Blob> = async () => options.source
): Promise<Asset> =>
  withMediaJob(async () => {
    const root = await navigator.storage.getDirectory()
    const media = await root.getDirectoryHandle('media', { create: true })
    const cached = await existingFile(media, plan.name)
    const input = cached ?? (await source())
    options.signal?.throwIfAborted()
    const temp = `.${crypto.randomUUID()}.part`
    const output = await media.getFileHandle(temp, { create: true })
    const request: MediaJobRequest = {
      assetId: options.assetId,
      inUs: options.inUs,
      outUs: options.outUs,
      source: input,
      kind: plan.kind,
      output,
      ...(cached && { cached }),
      ...(options.style && { style: options.style }),
    }
    try {
      const size = await processMedia(request, options, start)
      options.signal?.throwIfAborted()
      if (!cached) {
        if (!('move' in output) || typeof output.move !== 'function')
          throw new Error('This browser cannot move OPFS files')
        await output.move(plan.name)
      }
      options.onProgress?.(1)
      return {
        id: plan.id,
        uri: plan.uri,
        durationUs: plan.durationUs,
        kind: plan.kind,
        ...size,
      }
    } finally {
      await media.removeEntry(temp).catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'NotFoundError'))
          throw error
      })
    }
  }, options.signal)

const processMedia = (
  request: MediaJobRequest,
  options: MediaJobOptions,
  start: () => Worker
) =>
  new Promise<MediaSize>((resolve, reject) => {
    options.signal?.throwIfAborted()
    options.onProgress?.(0)
    options.signal?.throwIfAborted()
    const worker = start()
    let progress = 0
    const stop = () => {
      worker.terminate()
      options.signal?.removeEventListener('abort', abort)
    }
    const abort = () =>
      worker.postMessage({ abort: true } satisfies MediaJobCommand, [])
    options.signal?.addEventListener('abort', abort, { once: true })
    worker.addEventListener('message', (event: MessageEvent<MediaJobEvent>) => {
      if ('progress' in event.data) {
        if (options.signal?.aborted) return
        if (event.data.progress > progress) {
          progress = event.data.progress
          options.onProgress?.(progress)
        }
        return
      }
      stop()
      if (options.signal?.aborted) {
        reject(options.signal.reason)
        return
      }
      if ('error' in event.data) reject(new Error(event.data.error))
      if ('size' in event.data) resolve(event.data.size)
    })
    const fail = (error: unknown) => {
      stop()
      reject(options.signal?.aborted ? options.signal.reason : error)
    }
    worker.addEventListener('error', (event) => fail(new Error(event.message)))
    worker.addEventListener('messageerror', () => {
      fail(new Error('Could not read the media worker response'))
    })
    try {
      worker.postMessage(request, [])
    } catch (error) {
      fail(error)
    }
  })
