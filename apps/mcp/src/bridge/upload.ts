import { Buffer } from 'node:buffer'
import { createReadStream, type ReadStream } from 'node:fs'
import { CHUNK_BYTES, encodeFrame } from '@trimo/agent'

export type UploadTransfer = {
  stream: number
  name: string
  mime: string
  size: number
  source: AsyncIterable<Uint8Array> & { destroy?: (error?: Error) => unknown }
}

type UploadSocket = {
  OPEN: number
  readyState: number
  send(data: string | Buffer): void
}

type CreditWindow = {
  reserve: (bytes: number) => Promise<void>
  fail: (error: Error) => void
}

export const uploadStream = (path: string): UploadTransfer['source'] => {
  let stream: ReadStream | undefined
  return {
    [Symbol.asyncIterator]() {
      stream ??= createReadStream(path, { highWaterMark: CHUNK_BYTES })
      return stream[Symbol.asyncIterator]()
    },
    destroy: (error) => stream?.destroy(error),
  }
}

export const sendUpload = async (
  socket: UploadSocket,
  upload: UploadTransfer,
  window: CreditWindow,
  signal?: AbortSignal,
  onProgress?: (fraction: number) => void
) => {
  let sent = 0
  const abort = () => {
    const error = new Error('Upload cancelled')
    upload.source.destroy?.(error)
    window.fail(error)
  }
  signal?.addEventListener('abort', abort, { once: true })
  try {
    for await (const chunk of upload.source) {
      const bytes = Buffer.from(chunk)
      for (let offset = 0; offset < bytes.length; offset += CHUNK_BYTES) {
        const payload = bytes.subarray(offset, offset + CHUNK_BYTES)
        // oxlint-disable-next-line eslint/no-await-in-loop -- Each chunk waits for credit before the next frame is sent.
        await window.reserve(payload.length)
        if (signal?.aborted) throw new Error('Upload cancelled')
        if (socket.readyState !== socket.OPEN)
          throw new Error('Editor disconnected during upload')
        socket.send(Buffer.from(encodeFrame(upload.stream, payload)))
        sent += payload.length
        onProgress?.(upload.size === 0 ? 1 : sent / upload.size)
      }
    }
    if (signal?.aborted) throw new Error('Upload cancelled')
    socket.send(JSON.stringify({ type: 'stream.end', stream: upload.stream }))
  } catch (error) {
    if (socket.readyState === socket.OPEN)
      socket.send(
        JSON.stringify({
          type: 'stream.abort',
          stream: upload.stream,
          message: error instanceof Error ? error.message : 'Upload failed',
        })
      )
    throw error
  } finally {
    signal?.removeEventListener('abort', abort)
  }
}
