import {
  CHUNK_BYTES,
  createSendWindow,
  encodeFrame,
  WINDOW_BYTES,
} from '@trimo/agent'

type StreamSender = (data: string | Uint8Array) => void
type OutboundWindow = {
  window: ReturnType<typeof createSendWindow>
  acknowledged: number
  waiters: {
    bytes: number
    resolve: () => void
    reject: (error: Error) => void
  }[]
  failure?: Error
}

export const createOutboundStreams = (
  send: StreamSender,
  windowBytes = WINDOW_BYTES
) => {
  const streams = new Map<number, OutboundWindow>()
  let nextStream = 0

  const sendFile = async (
    requestId: string,
    file: Blob,
    name: string,
    mime: string,
    signal: AbortSignal,
    onProgress: (fraction: number) => void
  ) => {
    nextStream = (nextStream + 1) >>> 0
    const stream = nextStream
    const outbound = {
      window: createSendWindow(windowBytes),
      acknowledged: 0,
      waiters: [],
    } satisfies OutboundWindow
    streams.set(stream, outbound)
    const reader = file.stream().getReader()
    const abort = () => {
      fail(outbound, new Error('Stream cancelled'))
      void reader.cancel().catch(() => undefined)
    }
    signal.addEventListener('abort', abort, { once: true })
    try {
      send(
        JSON.stringify({
          type: 'stream.open',
          id: requestId,
          stream,
          name,
          mime,
          size: file.size,
        })
      )
      let sent = 0
      let pending = new Uint8Array(CHUNK_BYTES)
      let pendingBytes = 0
      const sendFrame = async (payload: Uint8Array) => {
        await outbound.window.reserve(payload.byteLength)
        if (signal.aborted) throw new Error('Stream cancelled')
        send(encodeFrame(stream, payload))
        sent += payload.byteLength
        onProgress(file.size === 0 ? 1 : sent / file.size)
      }
      const sendChunks = async (
        chunk: Uint8Array,
        offset: number
      ): Promise<void> => {
        if (offset >= chunk.byteLength) return
        const size = Math.min(
          CHUNK_BYTES - pendingBytes,
          chunk.byteLength - offset
        )
        pending.set(chunk.subarray(offset, offset + size), pendingBytes)
        pendingBytes += size
        if (pendingBytes === CHUNK_BYTES) {
          await sendFrame(pending)
          pending = new Uint8Array(CHUNK_BYTES)
          pendingBytes = 0
        }
        await sendChunks(chunk, offset + size)
      }
      const readChunk = async (): Promise<void> => {
        const chunk = await reader.read()
        if (chunk.done) return
        await sendChunks(chunk.value, 0)
        await readChunk()
      }
      await readChunk()
      if (pendingBytes > 0) await sendFrame(pending.subarray(0, pendingBytes))
      if (signal.aborted) throw new Error('Stream cancelled')
      await waitForAcknowledgement(outbound, sent)
      send(JSON.stringify({ type: 'stream.end', stream }))
      return { stream, bytes: sent }
    } catch (error) {
      send(
        JSON.stringify({
          type: 'stream.abort',
          stream,
          message: error instanceof Error ? error.message : 'Stream failed',
        })
      )
      throw error
    } finally {
      signal.removeEventListener('abort', abort)
      streams.delete(stream)
      reader.releaseLock()
    }
  }

  const acknowledge = (stream: number, bytes: number) => {
    const outbound = streams.get(stream)
    if (!outbound) return
    outbound.window.ack(bytes)
    outbound.acknowledged = Math.max(outbound.acknowledged, bytes)
    outbound.waiters = outbound.waiters.filter((waiter) => {
      if (waiter.bytes > outbound.acknowledged) return true
      waiter.resolve()
      return false
    })
  }

  const abort = (stream: number, message: string) => {
    const outbound = streams.get(stream)
    if (!outbound) return false
    fail(outbound, new Error(message))
    return true
  }

  const close = () =>
    streams.forEach((outbound) =>
      fail(outbound, new Error('Connection closed'))
    )

  return { sendFile, acknowledge, abort, close }
}

const waitForAcknowledgement = (outbound: OutboundWindow, bytes: number) => {
  if (outbound.failure) return Promise.reject(outbound.failure)
  if (outbound.acknowledged >= bytes) return Promise.resolve()
  return new Promise<void>((resolve, reject) =>
    outbound.waiters.push({ bytes, resolve, reject })
  )
}

const fail = (outbound: OutboundWindow, error: Error) => {
  outbound.failure = error
  outbound.window.fail(error)
  outbound.waiters.splice(0).forEach((waiter) => waiter.reject(error))
}

let current: ReturnType<typeof createOutboundStreams> | undefined

export const bindOutboundSender = (send: StreamSender) => {
  const outbound = createOutboundStreams(send)
  current?.close()
  current = outbound
  return () => {
    if (current !== outbound) return
    outbound.close()
    current = undefined
  }
}

export const sendOutboundFile = (
  requestId: string,
  file: Blob,
  name: string,
  mime: string,
  signal: AbortSignal,
  onProgress: (fraction: number) => void
) => {
  if (!current) throw new Error('The editor bridge is disconnected')
  return current.sendFile(requestId, file, name, mime, signal, onProgress)
}

export const acknowledgeOutboundStream = (stream: number, bytes: number) =>
  current?.acknowledge(stream, bytes)

export const abortOutboundStream = (stream: number, message: string) =>
  current?.abort(stream, message) ?? false
