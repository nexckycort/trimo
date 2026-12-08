import { withMediaJob } from '../derived/queue.ts'
import { followPreviews } from '../proxy.ts'
import type { MotionEvent, MotionRequest } from './protocol.ts'

export type MotionAnalysisOptions = {
  key: string
  source: Blob
  signal?: AbortSignal
  onProgress?: (progress: number) => void
}

export const analyzeMotion = (options: MotionAnalysisOptions) => {
  if (!options.key || /[/\\]/.test(options.key))
    return Promise.reject(new Error('Invalid motion track key'))
  return withMediaJob(async () => {
    options.signal?.throwIfAborted()
    const root = await navigator.storage.getDirectory()
    const proxies = await root.getDirectoryHandle('proxies', { create: true })
    const key = options.key
    await removeLeftovers(proxies, key)
    const temp = `${key}.${crypto.randomUUID()}.part`
    const handle = await proxies.getFileHandle(temp, { create: true })
    try {
      if (!('move' in handle) || typeof handle.move !== 'function')
        throw new Error('This browser cannot move OPFS files')
      options.onProgress?.(0)
      const track = await measure(options)
      const writable = await handle.createWritable()
      await writable.write(track)
      await writable.close()
      options.signal?.throwIfAborted()
      await handle.move(`${key}.json`)
      options.onProgress?.(1)
    } finally {
      await removeIfPresent(proxies, temp)
    }
  }, options.signal)
}

const removeLeftovers = async (
  proxies: FileSystemDirectoryHandle,
  key: string
) => {
  const names = await Array.fromAsync(proxies.keys())
  await Promise.all(
    names
      .filter((name) => name.startsWith(`${key}.`) && name.endsWith('.part'))
      .map((name) => removeIfPresent(proxies, name))
  )
}

const removeIfPresent = (proxies: FileSystemDirectoryHandle, name: string) =>
  proxies.removeEntry(name).catch((error: unknown) => {
    if (!(error instanceof DOMException && error.name === 'NotFoundError'))
      throw error
  })

const measure = (options: MotionAnalysisOptions) =>
  new Promise<string>((resolve, reject) => {
    const worker = new Worker(new URL('./motion.worker.ts', import.meta.url), {
      type: 'module',
    })
    const unfollow = followPreviews(worker)
    const stop = () => {
      unfollow()
      worker.terminate()
      options.signal?.removeEventListener('abort', abort)
    }
    const fail = (error: unknown) => {
      stop()
      reject(error)
    }
    const abort = () => fail(options.signal?.reason)
    options.signal?.addEventListener('abort', abort, { once: true })
    worker.addEventListener('message', (event: MessageEvent<MotionEvent>) => {
      const message = event.data
      if ('progress' in message) {
        options.onProgress?.(message.progress)
        return
      }
      if ('error' in message) {
        fail(new Error(message.error))
        return
      }
      stop()
      resolve(message.track)
    })
    worker.addEventListener('messageerror', () =>
      fail(new Error('Could not read the motion analysis result'))
    )
    worker.addEventListener('error', (event) => fail(new Error(event.message)))
    worker.postMessage({ source: options.source } satisfies MotionRequest, [])
  })
