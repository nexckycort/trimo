import { motionTrackKey } from '@trimo/core'
import { withMediaJob } from '../derived/queue.ts'
import type { MotionEvent, MotionRequest } from './protocol.ts'

export type MotionAnalysisOptions = {
  assetId: string
  source: Blob
  signal?: AbortSignal
  onProgress?: (progress: number) => void
}

export const analyzeMotion = (options: MotionAnalysisOptions) =>
  withMediaJob(async () => {
    options.signal?.throwIfAborted()
    options.onProgress?.(0)
    const track = await measure(options)
    const root = await navigator.storage.getDirectory()
    const proxies = await root.getDirectoryHandle('proxies', { create: true })
    const key = motionTrackKey(options.assetId)
    const temp = `${key}.${crypto.randomUUID()}.part`
    const handle = await proxies.getFileHandle(temp, { create: true })
    try {
      const writable = await handle.createWritable()
      await writable.write(track)
      await writable.close()
      options.signal?.throwIfAborted()
      if (!('move' in handle) || typeof handle.move !== 'function')
        throw new Error('This browser cannot move OPFS files')
      await handle.move(`${key}.json`)
      options.onProgress?.(1)
    } finally {
      await proxies.removeEntry(temp).catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'NotFoundError'))
          throw error
      })
    }
  }, options.signal)

const measure = (options: MotionAnalysisOptions) =>
  new Promise<string>((resolve, reject) => {
    const worker = new Worker(new URL('./motion.worker.ts', import.meta.url), {
      type: 'module',
    })
    const stop = () => {
      worker.terminate()
      options.signal?.removeEventListener('abort', abort)
    }
    const abort = () => {
      stop()
      reject(options.signal?.reason)
    }
    options.signal?.addEventListener('abort', abort, { once: true })
    worker.addEventListener('message', (event: MessageEvent<MotionEvent>) => {
      const message = event.data
      if ('progress' in message) {
        options.onProgress?.(message.progress)
        return
      }
      stop()
      if ('error' in message) {
        reject(new Error(message.error))
        return
      }
      resolve(message.track)
    })
    worker.addEventListener('error', (event) => {
      stop()
      reject(new Error(event.message))
    })
    worker.postMessage({ source: options.source } satisfies MotionRequest, [])
  })
