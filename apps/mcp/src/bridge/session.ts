import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import {
  AgentError,
  createSendWindow,
  decodeEditorMessage,
  ERROR_CODES,
  WINDOW_BYTES,
} from '@trimo/agent'
import type { RawData } from 'ws'
import { sendUpload, type UploadTransfer } from './upload.js'

export type CallOptions = {
  signal?: AbortSignal
  idleMs?: number
  onProgress?: (progress: number, message?: string) => void
  uploads?: readonly UploadTransfer[]
}

const noCancelTimeout: () => void = () => undefined

type Pending = {
  resolve: (result: unknown) => void
  reject: (error: AgentError) => void
  reset: () => void
  clear: () => void
  signal?: AbortSignal
  abort?: () => void
  onProgress?: CallOptions['onProgress']
  cancelUploads?: () => void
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
  let commands: readonly string[] = []
  let app: { name: string; tabId: string } | undefined
  const pending = new Map<string, Pending>()
  const streams = new Map<
    number,
    { window: ReturnType<typeof createSendWindow>; request: Pending }
  >()
  const waiters = new Set<(socket: SessionSocket) => void>()
  const attach = (
    socket: SessionSocket,
    supportedCommands: readonly string[],
    editorApp?: { name: string; tabId: string }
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
    commands = supportedCommands
    app = editorApp
    waiters.forEach((resolve) => resolve(socket))
    waiters.clear()
    socket.on('message', (data, binary) => {
      if (binary) return
      const decoded = decodeEditorMessage(parseMessage(data))
      if (decoded._tag !== 'Success') return
      const message = decoded.success
      if (message.type === 'stream.ack') {
        const upload = streams.get(message.stream)
        upload?.window.ack(message.bytes)
        upload?.request.reset()
        return
      }
      if (message.type === 'stream.abort') {
        streams
          .get(message.stream)
          ?.window.fail(new AgentError('unsupported_media', message.message))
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
      pending.delete(message.id)
      finish(request)
      if (message.ok) request.resolve(message.result)
      else
        request.reject(
          new AgentError(
            ERROR_CODES.find((code) => code === message.error?.code) ??
              'internal',
            message.error?.message ?? 'Editor command failed',
            message.error?.hint
          )
        )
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
  const call = async (
    command: string,
    params: unknown,
    options: CallOptions = {}
  ) => {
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
        resolve,
        reject,
        reset,
        clear,
        abort,
        ...(options.signal && { signal: options.signal }),
        ...(options.onProgress && { onProgress: options.onProgress }),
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
    call,
    get app() {
      return app
    },
    get controller() {
      return controller
    },
  }
}

const finish = (request: Pending) => {
  request.clear()
  request.cancelUploads?.()
}

const messageText = (data: RawData) =>
  Array.isArray(data)
    ? Buffer.concat(data).toString()
    : data instanceof ArrayBuffer
      ? Buffer.from(new Uint8Array(data)).toString()
      : data.toString()

const parseMessage = (data: RawData) => {
  try {
    return JSON.parse(messageText(data)) as unknown
  } catch {
    return undefined
  }
}
