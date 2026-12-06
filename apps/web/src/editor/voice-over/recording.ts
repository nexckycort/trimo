import { type Asset, MIN_CLIP_US } from '@trimo/core'
import { removeFile, requestPersistence } from '@/storage/opfs'
// oxlint-disable-next-line import/default -- Vite exports the bundled worklet URL.
import captureUrl from './capture-worklet.ts?worker&url'
import {
  type CaptureCommand,
  type EncoderCommand,
  type EncoderEvent,
  RECORDING_RATE,
} from './recording-protocol'

const CANCEL_TIMEOUT_MS = 2_000

export async function prepareRecording(
  signal: AbortSignal,
  events: { onLevel: (level: number) => void; onEnded: () => void }
) {
  const context = new AudioContext({ sampleRate: RECORDING_RATE })
  const id = crypto.randomUUID()
  const uri = `media/${id}.m4a`
  let stream: MediaStream | undefined
  let worker: Worker | undefined
  let node: AudioWorkletNode | undefined
  let keepFile = false
  let disposed = false
  const dispose = () => {
    if (disposed) return
    disposed = true
    signal.removeEventListener('abort', dispose)
    node?.port.close()
    node?.disconnect()
    stream?.getTracks().forEach((track) => track.stop())
    if (context.state !== 'closed') void context.close().catch(() => undefined)
    const encoder = worker
    if (keepFile || !encoder) {
      encoder?.terminate()
      return
    }
    void cancelEncoder(encoder)
      .then(() => {
        encoder.terminate()
        return removeFile(uri)
      })
      .catch(() => undefined)
  }
  signal.addEventListener('abort', dispose, { once: true })
  void requestPersistence().catch(() => undefined)

  try {
    const media = navigator.mediaDevices
      .getUserMedia({
        audio: { channelCount: 1, echoCancellation: true },
      })
      .then((input) => {
        if (signal.aborted) input.getTracks().forEach((track) => track.stop())
        signal.throwIfAborted()
        stream = input
        return input
      })
    const [input] = await Promise.all([
      media,
      context.resume(),
      context.audioWorklet.addModule(captureUrl),
    ])
    signal.throwIfAborted()
    const track = input.getAudioTracks()[0]
    track?.addEventListener('ended', events.onEnded, { once: true })
    const settings: MediaTrackSettings & { latency?: number } =
      track?.getSettings() ?? {}

    node = new AudioWorkletNode(context, 'trimo-voice-capture', {
      channelCount: 1,
      channelCountMode: 'explicit',
    })
    node.port.addEventListener('message', ({ data }: MessageEvent<number>) =>
      events.onLevel(data)
    )
    node.port.start()
    context
      .createMediaStreamSource(input)
      .connect(node)
      .connect(context.destination)

    const channel = new MessageChannel()
    const capture = node.port
    capture.postMessage(
      { type: 'connect', port: channel.port1 } satisfies CaptureCommand,
      [channel.port1]
    )
    worker = new Worker(new URL('./encode.worker.ts', import.meta.url), {
      type: 'module',
    })
    const ready = Promise.withResolvers<void>()
    const saved = Promise.withResolvers<number>()
    void saved.promise.catch(() => undefined)
    const fail = (error: unknown) => {
      ready.reject(error)
      saved.reject(error)
    }
    signal.addEventListener('abort', () => fail(signal.reason), { once: true })
    worker.addEventListener('error', fail)
    worker.addEventListener(
      'message',
      ({ data }: MessageEvent<EncoderEvent>) => {
        if (data.type === 'ready') ready.resolve()
        if (data.type === 'saved') saved.resolve(data.durationUs)
        if (data.type === 'failed')
          fail(new Error('Could not encode voice-over'))
      }
    )
    worker.postMessage(
      {
        type: 'start',
        filename: `${id}.m4a`,
        port: channel.port2,
      } satisfies EncoderCommand,
      [channel.port2]
    )
    await ready.promise
    signal.throwIfAborted()
    return {
      dispose,
      inputLatencyUs: Math.round((settings.latency ?? 0) * 1e6),
      start: () => {
        capture.postMessage({ type: 'start' } satisfies CaptureCommand, [])
        return performance.now()
      },
      async stop(): Promise<Asset | null> {
        track?.removeEventListener('ended', events.onEnded)
        capture.postMessage({ type: 'stop' } satisfies CaptureCommand, [])
        input.getTracks().forEach((each) => each.stop())
        const durationUs = await saved.promise
        if (durationUs < MIN_CLIP_US) return null
        keepFile = true
        return { id, uri, kind: 'audio', durationUs, width: 0, height: 0 }
      },
    }
  } catch (error) {
    dispose()
    throw error
  }
}

const cancelEncoder = (encoder: Worker) =>
  new Promise<void>((resolve) => {
    const timeout = setTimeout(resolve, CANCEL_TIMEOUT_MS)
    encoder.addEventListener(
      'message',
      ({ data }: MessageEvent<EncoderEvent>) => {
        if (data.type !== 'cancelled') return
        clearTimeout(timeout)
        resolve()
      }
    )
    encoder.postMessage({ type: 'cancel' } satisfies EncoderCommand, [])
  })
