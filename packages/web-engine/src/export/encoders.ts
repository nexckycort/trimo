import { EncodedPacket } from 'mediabunny'

const QUEUE_LIMIT = 4

export class VideoEncodingError extends Error {}

type Encoder = AudioEncoder | VideoEncoder

export function packetWriter(fail: (error: unknown) => void) {
  let pending = Promise.resolve()
  let queued = 0
  return {
    write(
      chunk: EncodedAudioChunk | EncodedVideoChunk,
      append: (packet: EncodedPacket) => Promise<void>
    ) {
      const packet = EncodedPacket.fromEncodedChunk(chunk)
      queued++
      pending = pending.then(() => append(packet)).finally(() => queued--)
      void pending.catch(fail)
    },
    ready: () => (queued >= QUEUE_LIMIT ? pending : Promise.resolve()),
    drain: () => pending,
  }
}

export async function encoderReady(encoder: Encoder, signal: AbortSignal) {
  signal.throwIfAborted()
  if (encoder.encodeQueueSize < QUEUE_LIMIT) return
  await new Promise<void>((resolve, reject) => {
    const clean = () => {
      signal.removeEventListener('abort', abort)
      encoder.removeEventListener('dequeue', dequeue)
    }
    const dequeue = () => {
      if (encoder.encodeQueueSize >= QUEUE_LIMIT) return
      clean()
      resolve()
    }
    const abort = () => {
      clean()
      reject(signal.reason)
    }
    encoder.addEventListener('dequeue', dequeue)
    signal.addEventListener('abort', abort, { once: true })
  })
}
