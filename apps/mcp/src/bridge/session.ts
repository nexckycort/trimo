import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import {
  accessError,
  AgentError,
  FULL_AGENT_ACCESS,
  type AgentAccess,
  createSendWindow,
  decodeFrame,
  decodeEditorMessage,
  ERROR_CODES,
  WINDOW_BYTES,
} from '@trimo/agent'
import type { RawData } from 'ws'
import type { DownloadReceiver } from './download.js'
import { parseMessage } from './message.js'
import { sendUpload, type UploadTransfer } from './upload.js'

export type CallOptions = {
  signal?: AbortSignal
  idleMs?: number
  onProgress?: (progress: number, message?: string) => void
  uploads?: readonly UploadTransfer[]
  download?: DownloadReceiver
  feature?: string
}

const noCancelTimeout: () => void = () => undefined

type Pending = {
  command: string
  resolve: (result: unknown) => void
  reject: (error: AgentError) => void
  reset: () => void
  clear: () => void
  signal?: AbortSignal
  abort?: () => void
  onProgress?: CallOptions['onProgress']
  cancelUploads?: () => void
  download?: DownloadReceiver
  cancelDownload?: () => void
}
type SessionSocket = {
  OPEN: number
  readyState: number
  send(message: string | Buffer): void
  on(
    event: 'message',
    listener: (data: RawData, binary: boolean) => void
  ): unknown
  on(event: 'close', listener: () => void): unknown
}

export const createSession = (
  pairingUrl: () => Promise<string>,
  reconnectWaitMs = 5_000,
  schedule: (callback: () => void, delayMs: number) => () => void = (
    callback,
    delayMs
  ) => {
    const timeout = setTimeout(callback, delayMs)
    return () => clearTimeout(timeout)
  }
) => {
  let controller: SessionSocket | undefined
  let access = FULL_AGENT_ACCESS
  let commands: readonly string[] = []
  let features: readonly string[] = []
  let app: { name: string; tabId: string } | undefined
  const pending = new Map<string, Pending>()
  const streams = new Map<
    number,
    { window: ReturnType<typeof createSendWindow>; request: Pending }
  >()
  const downloads = new Map<
    number,
    { receiver: DownloadReceiver; request: Pending }
  >()
  const waiters = new Set<(socket: SessionSocket) => void>()
  const failDownload = (
    download: { receiver: DownloadReceiver; request: Pending },
    error: unknown,
    socket: SessionSocket
  ) => {
    const stream = download.receiver.stream
    if (stream !== undefined && socket.readyState === socket.OPEN)
      socket.send(
        JSON.stringify({
          type: 'stream.abort',
          stream,
          message: error instanceof Error ? error.message : 'Download failed',
        })
      )
    const requestId = download.receiver.requestId
    if (!requestId || !pending.has(requestId)) return
    pending.delete(requestId)
    finish(download.request)
    download.request.reject(downloadError(error))
  }
  const attach = (
    socket: SessionSocket,
    supportedCommands: readonly string[],
    editorApp?: { name: string; tabId: string },
    editorFeatures: readonly string[] = [],
    editorAccess: AgentAccess = FULL_AGENT_ACCESS
  ) => {
    if (controller && controller !== socket) {
      pending.forEach((request) => {
        finish(request)
        request.reject(
          new AgentError(
            'editor_disconnected',
            'The editor connection was replaced'
          )
        )
      })
      pending.clear()
    }
    controller = socket
    access = editorAccess
    commands = supportedCommands
    features = editorFeatures
    app = editorApp
    waiters.forEach((resolve) => resolve(socket))
    waiters.clear()
    socket.on('message', (data, binary) => {
      if (controller !== socket) return
      if (binary) {
        const frame = rawBuffer(data)
        const decodedFrame = safeDecodeFrame(frame)
        if (!decodedFrame) return
        const download = downloads.get(decodedFrame.stream)
        if (!download) return
        void download.receiver
          .write(frame)
          .then((ack) => {
            download.request.reset()
            if (socket.readyState === socket.OPEN)
              socket.send(JSON.stringify({ type: 'stream.ack', ...ack }))
          })
          .catch((error: unknown) => failDownload(download, error, socket))
        return
      }
      const decoded = decodeEditorMessage(parseMessage(data))
      if (decoded._tag !== 'Success') return
      const message = decoded.success
      if (message.type === 'access.changed') {
        access = message.access
        pending.forEach((request, id) => {
          const denied = accessError(request.command, access)
          if (!denied) return
          pending.delete(id)
          finish(request)
          request.reject(denied)
        })
        return
      }
      if (message.type === 'stream.open') {
        const request = pending.get(message.id)
        const receiver = request?.download
        if (!request || !receiver) return
        downloads.set(message.stream, {
          receiver,
          request,
        })
        request.cancelDownload = () => downloads.delete(message.stream)
        void receiver
          .open(message)
          .catch((error: unknown) =>
            failDownload({ receiver, request }, error, socket)
          )
        request.reset()
        return
      }
      if (message.type === 'stream.end') {
        const download = downloads.get(message.stream)
        if (!download) return
        void download.receiver
          .end(message.stream)
          .then(() => download.request.reset())
          .catch((error: unknown) => failDownload(download, error, socket))
        return
      }
      if (message.type === 'stream.abort') {
        const download = downloads.get(message.stream)
        if (!download) {
          streams
            .get(message.stream)
            ?.window.fail(new AgentError('unsupported_media', message.message))
          return
        }
        void download.receiver.abort(message.stream, message.message).then(
          () => failDownload(download, new Error(message.message), socket),
          (error: unknown) => failDownload(download, error, socket)
        )
        return
      }
      if (message.type === 'stream.ack') {
        const upload = streams.get(message.stream)
        upload?.window.ack(message.bytes)
        upload?.request.reset()
        return
      }
      if (message.type === 'progress') {
        const request = pending.get(message.id)
        request?.onProgress?.(message.progress, message.message)
        request?.reset()
        return
      }
      if (message.type !== 'response') return
      const request = pending.get(message.id)
      if (!request) return
      if (message.ok && request.download) {
        void request.download.completed.then(
          () => {
            if (!pending.has(message.id)) return
            pending.delete(message.id)
            finish(request)
            request.resolve(message.result)
          },
          (error: unknown) => {
            if (!pending.has(message.id)) return
            pending.delete(message.id)
            finish(request)
            request.reject(downloadError(error))
          }
        )
        return
      }
      pending.delete(message.id)
      finish(request)
      if (!message.ok) {
        request.reject(
          new AgentError(
            ERROR_CODES.find((code) => code === message.error?.code) ??
              'internal',
            message.error?.message ?? 'Editor command failed',
            message.error?.hint
          )
        )
      } else request.resolve(message.result)
    })
    socket.on('close', () => {
      if (controller !== socket) return
      controller = undefined
      pending.forEach((request) => {
        finish(request)
        request.reject(
          new AgentError('editor_disconnected', 'The editor disconnected')
        )
      })
      pending.clear()
    })
  }
  const waitForSocket = (timeoutMs: number) =>
    controller
      ? Promise.resolve(controller)
      : new Promise<SessionSocket | undefined>((resolve) => {
          let cancelTimeout = noCancelTimeout
          const waiter = (socket: SessionSocket) => {
            cancelTimeout()
            waiters.delete(waiter)
            resolve(socket)
          }
          cancelTimeout = schedule(() => {
            waiters.delete(waiter)
            resolve(undefined)
          }, timeoutMs)
          waiters.add(waiter)
        })
  const assertAccess = (command: string) => {
    if (!controller) return
    const denied = accessError(command, access)
    if (denied) throw denied
  }
  const ready = async (command: string, feature?: string) => {
    const socket = await waitForSocket(reconnectWaitMs)
    if (!socket)
      throw new AgentError(
        'not_connected',
        'No editor is connected',
        `Open ${await pairingUrl()} and call connect`
      )
    if (!commands.includes(command))
      throw new AgentError(
        'unsupported_by_editor',
        'The connected editor does not support this command',
        'Reload the editor tab'
      )
    if (feature && !features.includes(feature))
      throw new AgentError(
        'unsupported_by_editor',
        `The connected editor does not support ${feature}`,
        'Reload the editor tab or update Trimo'
      )
    return socket
  }
  const call = async (
    command: string,
    params: unknown,
    options: CallOptions = {}
  ) => {
    const socket = await ready(command, options.feature)
    assertAccess(command)
    const id = randomUUID()
    return new Promise<unknown>((resolve, reject) => {
      let cancelTimeout = noCancelTimeout
      const clear = () => {
        cancelTimeout()
        options.signal?.removeEventListener('abort', abort)
      }
      const reset = () => {
        cancelTimeout()
        cancelTimeout = schedule(
          () => {
            pending.delete(id)
            finish(request)
            if (socket.readyState === socket.OPEN)
              socket.send(JSON.stringify({ type: 'cancel', id }))
            reject(new AgentError('timeout', `Command ${command} timed out`))
          },
          options.idleMs ?? (options.uploads?.length ? 60_000 : 30_000)
        )
      }
      const abort = () => {
        pending.delete(id)
        finish(request)
        if (socket.readyState === socket.OPEN)
          socket.send(JSON.stringify({ type: 'cancel', id }))
        reject(new AgentError('cancelled', `Command ${command} was cancelled`))
      }
      const request: Pending = {
        command,
        resolve,
        reject,
        reset,
        clear,
        abort,
        ...(options.signal && { signal: options.signal }),
        ...(options.onProgress && { onProgress: options.onProgress }),
        ...(options.download && { download: options.download }),
      }
      const uploadController = new AbortController()
      const windows = options.uploads?.map((upload) => ({
        stream: upload.stream,
        window: createSendWindow(WINDOW_BYTES),
      }))
      request.cancelUploads = () => {
        uploadController.abort()
        windows?.forEach(({ stream, window }) => {
          streams.delete(stream)
          window.fail(new Error('Upload finished'))
        })
        options.uploads?.forEach((upload) =>
          upload.source.destroy?.(new Error('Upload finished'))
        )
      }
      pending.set(id, request)
      windows?.forEach(({ stream, window }) =>
        streams.set(stream, { window, request })
      )
      reset()
      if (options.signal?.aborted) {
        abort()
        return
      }
      options.signal?.addEventListener('abort', abort, { once: true })
      socket.send(JSON.stringify({ type: 'request', id, command, params }))
      options.uploads?.forEach((upload) => {
        const window = windows?.find(
          (entry) => entry.stream === upload.stream
        )?.window
        if (!window) return
        void sendUpload(
          socket,
          upload,
          window,
          uploadController.signal,
          (fraction) => options.onProgress?.(fraction, `Sending ${upload.name}`)
        ).catch((error: unknown) => {
          if (!pending.has(id)) return
          pending.delete(id)
          finish(request)
          if (socket.readyState === socket.OPEN)
            socket.send(JSON.stringify({ type: 'cancel', id }))
          reject(
            error instanceof AgentError
              ? error
              : new AgentError(
                  'file_not_found',
                  `Could not upload ${upload.name}`,
                  error instanceof Error ? error.message : undefined
                )
          )
        })
      })
    })
  }
  return {
    attach,
    ready,
    assertAccess,
    call,
    get app() {
      return app
    },
    get access() {
      return controller ? access : undefined
    },
    get controller() {
      return controller
    },
  }
}

const safeDecodeFrame = (frame: Buffer) => {
  try {
    return decodeFrame(frame)
  } catch {
    return undefined
  }
}

const finish = (request: Pending) => {
  request.clear()
  request.cancelUploads?.()
  request.cancelDownload?.()
  if (request.download)
    void request.download.cancel(new Error('Download finished'))
}

const downloadError = (error: unknown) =>
  error instanceof AgentError
    ? error
    : new AgentError(
        'export_failed',
        error instanceof Error ? error.message : 'The export download failed'
      )

const rawBuffer = (data: RawData) =>
  Array.isArray(data)
    ? Buffer.concat(data)
    : data instanceof ArrayBuffer
      ? Buffer.from(data)
      : ArrayBuffer.isView(data)
        ? Buffer.from(data.buffer, data.byteOffset, data.byteLength)
        : Buffer.from(data)
