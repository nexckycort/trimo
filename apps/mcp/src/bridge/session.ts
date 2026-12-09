import { randomUUID } from 'node:crypto'
import { AgentError, decodeEditorMessage, ERROR_CODES } from '@trimo/agent'
import type { RawData } from 'ws'

export type CallOptions = {
  signal?: AbortSignal
  idleMs?: number
  onProgress?: (progress: number, message?: string) => void
}

type Pending = {
  resolve: (result: unknown) => void
  reject: (error: AgentError) => void
  reset: () => void
  clear: () => void
  signal?: AbortSignal
  abort?: () => void
  onProgress?: CallOptions['onProgress']
}
type SessionSocket = {
  OPEN: number
  readyState: number
  send(message: string): void
  on(
    event: 'message',
    listener: (data: RawData, binary: boolean) => void
  ): unknown
  on(event: 'close', listener: () => void): unknown
}

export const createSession = (
  pairingUrl: () => Promise<string>,
  reconnectWaitMs = 5_000
) => {
  let controller: SessionSocket | undefined
  let commands: readonly string[] = []
  let app: { name: string; tabId: string } | undefined
  const pending = new Map<string, Pending>()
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
          const waiter = (socket: SessionSocket) => {
            clearTimeout(timeout)
            waiters.delete(waiter)
            resolve(socket)
          }
          const timeout = setTimeout(() => {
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
      let timeout: ReturnType<typeof setTimeout>
      const clear = () => {
        clearTimeout(timeout)
        options.signal?.removeEventListener('abort', abort)
      }
      const reset = () => {
        clearTimeout(timeout)
        timeout = setTimeout(() => {
          pending.delete(id)
          clear()
          if (socket.readyState === socket.OPEN)
            socket.send(JSON.stringify({ type: 'cancel', id }))
          reject(new AgentError('timeout', `Command ${command} timed out`))
        }, options.idleMs ?? 30_000)
      }
      const abort = () => {
        pending.delete(id)
        clear()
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
      pending.set(id, request)
      reset()
      if (options.signal?.aborted) {
        abort()
        return
      }
      options.signal?.addEventListener('abort', abort, { once: true })
      socket.send(JSON.stringify({ type: 'request', id, command, params }))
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

const finish = (request: Pending) => request.clear()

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
