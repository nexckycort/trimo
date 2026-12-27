import { open, rename, unlink, type FileHandle } from 'node:fs/promises'
import { AgentError, decodeFrame } from '@trimo/agent'
import { publishExclusive } from '../publish.js'

export type DownloadOpen = {
  id: string
  stream: number
  name: string
  mime: string
  size: number
}

export type DownloadReceiver = ReturnType<typeof createDownload>
const activeDownloads = new Set<DownloadReceiver>()

export const hasActiveDownload = (path: string) =>
  [...activeDownloads].some((download) => download.path === path)

export const cleanupDownloads = async () => {
  await Promise.all(
    [...activeDownloads].map(async (download) => {
      await download.cancel(new Error('Server is shutting down'))
      await download.completed.catch(() => undefined)
    })
  )
}

export const createDownload = (
  path: string,
  options: {
    overwrite?: boolean
    onProgress?: (fraction: number) => void
    openPart?: typeof open
  } = {}
) => {
  const partPath = `${path}.part`
  let handle: FileHandle | undefined
  let opening: Promise<void> | undefined
  let ownsPart = false
  let requestId: string | undefined
  let stream: number | undefined
  let size = 0
  let received = 0
  let writing = Promise.resolve()
  let resolve!: () => void
  let reject!: (error: Error) => void
  let settled = false
  const completed = new Promise<void>((accept, fail) => {
    resolve = accept
    reject = fail
  })
  void completed.catch(() => undefined)

  const openStream = (metadata: DownloadOpen) => {
    if (handle || stream !== undefined)
      throw new Error('A download stream is already open')
    requestId = metadata.id
    stream = metadata.stream
    size = metadata.size
    activeDownloads.add(download)
    opening = (options.openPart ?? open)(partPath, 'wx').then(async (file) => {
      ownsPart = true
      if (!settled) {
        handle = file
      } else {
        await file.close()
      }
    })
    return opening.catch(async (error: unknown) => {
      await fail(error)
      throw error
    })
  }

  const write = (frame: Uint8Array) => {
    const decoded = decodeFrame(frame)
    const task = writing.then(async () => {
      await opening
      if (!handle || decoded.stream !== stream)
        throw new Error('Download frame has no matching open stream')
      const total = received + decoded.payload.byteLength
      if (total > size) throw new Error('Download exceeded its declared size')
      await handle.writeFile(decoded.payload)
      received = total
      options.onProgress?.(size === 0 ? 1 : received / size)
      return { stream: decoded.stream, bytes: received }
    })
    writing = task.then(
      () => undefined,
      () => undefined
    )
    return task
  }

  const end = async (streamId: number) => {
    await writing
    await opening
    if (streamId !== stream || !handle)
      throw new Error('Download end has no matching open stream')
    if (received !== size)
      throw new Error('Download ended before its declared size')
    const current = handle
    handle = undefined
    settled = true
    try {
      await current.close()
      if (options.overwrite) await rename(partPath, path)
      else {
        await publishExclusive(partPath, path)
        await unlink(partPath)
      }
      ownsPart = false
      resolve()
    } catch (error) {
      await unlink(partPath).catch(() => undefined)
      const reason =
        error instanceof Error && 'code' in error && error.code === 'EEXIST'
          ? new AgentError('file_exists', `Output file already exists: ${path}`)
          : error
      reject(reason instanceof Error ? reason : new Error('Download failed'))
      throw reason
    }
  }

  const abort = async (streamId: number, message: string) => {
    if (streamId !== stream) return
    await fail(new Error(message))
  }

  const fail = async (error: unknown) => {
    if (settled) return
    settled = true
    await opening?.catch(() => undefined)
    const current = handle
    handle = undefined
    await current?.close().catch(() => undefined)
    if (ownsPart) {
      ownsPart = false
      await unlink(partPath).catch(() => undefined)
    }
    reject(error instanceof Error ? error : new Error('Download failed'))
  }

  const download = {
    open: openStream,
    write,
    end,
    abort,
    cancel: fail,
    path,
    completed,
    get requestId() {
      return requestId
    },
    get stream() {
      return stream
    },
  }
  void completed.then(
    () => activeDownloads.delete(download),
    () => activeDownloads.delete(download)
  )
  return download
}
