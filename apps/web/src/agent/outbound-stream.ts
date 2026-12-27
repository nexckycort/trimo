import {
  CHUNK_BYTES,
  createSendWindow,
  encodeFrame,
  WINDOW_BYTES,
} from '@trimo/agent'

type StreamSender = (data: string | Uint8Array) => void

export const createOutboundStreams = (
  send: StreamSender,
  windowBytes = WINDOW_BYTES
) => {
  const streams = new Map<number, ReturnType<typeof createSendWindow>>()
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
    const outbound = createSendWindow(windowBytes)
    streams.set(stream, outbound)
    const reader = file.stream().getReader()
    const abort = () => {
      outbound.fail(new Error('Stream cancelled'))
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
        await outbound.reserve(payload.byteLength)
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
      await outbound.drained()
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

  const acknowledge = (stream: number, bytes: number) =>
    streams.get(stream)?.ack(bytes)

  const abort = (stream: number, message: string) => {
    const outbound = streams.get(stream)
    if (!outbound) return false
    outbound.fail(new Error(message))
    return true
  }

  const close = () =>
    streams.forEach((outbound) => outbound.fail(new Error('Connection closed')))

  return { sendFile, acknowledge, abort, close }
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
