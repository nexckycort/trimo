import { type Asset, MIN_CLIP_US } from '@trimo/core'
import { removeFile, requestPersistence } from '@/storage/opfs'
// oxlint-disable-next-line import/default -- Vite exports the bundled worklet URL.
import captureUrl from './capture-worklet.ts?worker&url'
import {
  type CaptureCommand,
  type EncoderEvent,
  type EncoderStart,
  RECORDING_RATE,
} from './recording-protocol'

export async function prepareRecording(
  signal: AbortSignal,
  onLevel: (level: number) => void
) {
  const context = new AudioContext({ sampleRate: RECORDING_RATE })
  const id = crypto.randomUUID()
  let stream: MediaStream | undefined
  let worker: Worker | undefined
  let node: AudioWorkletNode | undefined
  let uri: string | undefined
  let keepFile = false
  const dispose = () => {
    signal.removeEventListener('abort', dispose)
    node?.port.close()
    node?.disconnect()
    stream?.getTracks().forEach((track) => track.stop())
    worker?.terminate()
    if (context.state !== 'closed') void context.close().catch(() => undefined)
    if (uri && !keepFile) void removeFile(uri).catch(() => undefined)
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

    node = new AudioWorkletNode(context, 'trimo-voice-capture', {
      channelCount: 1,
      channelCountMode: 'explicit',
    })
    node.port.addEventListener('message', ({ data }: MessageEvent<number>) =>
      onLevel(data)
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
        if (data.type === 'path') uri = data.uri
        if (data.type === 'ready') ready.resolve()
        if (data.type === 'saved') saved.resolve(data.durationUs)
        if (data.type === 'failed')
          fail(new Error('Could not encode voice-over'))
      }
    )
    worker.postMessage({ id, port: channel.port2 } satisfies EncoderStart, [
      channel.port2,
    ])
    await ready.promise
    signal.throwIfAborted()
    return {
      dispose,
      start: () =>
        capture.postMessage({ type: 'start' } satisfies CaptureCommand, []),
      async stop(): Promise<Asset | null> {
        capture.postMessage({ type: 'stop' } satisfies CaptureCommand, [])
        input.getTracks().forEach((track) => track.stop())
        const durationUs = await saved.promise
        if (!uri || durationUs < MIN_CLIP_US) return null
        keepFile = true
        return { id, uri, kind: 'audio', durationUs, width: 0, height: 0 }
      },
    }
  } catch (error) {
    dispose()
    throw error
  }
}
