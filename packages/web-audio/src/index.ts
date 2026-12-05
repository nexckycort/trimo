import type { EngineTimeline } from '@trimo/core'
import type { AudioProbe } from './probe.ts'
import { audioSchedule, framesAt, type AudioSpan } from './schedule.ts'
import {
  createTransport,
  EPOCH,
  PCM_CAPACITY,
  PLAYING,
  REQUESTED_FRAME,
  transportFrame,
  type DecodeCommand,
  type OutputOptions,
} from './transport.ts'
import workletUrl from './worklet.ts?worker&url'

type AudioEngineOptions = {
  sampleRate?: number
  probe?: AudioProbe
  mixerWasm?: WebAssembly.Module
  onDecodeError?: (error: { uri: string; message: string }) => void
}

export async function createAudioEngine(options: AudioEngineOptions = {}) {
  if (!crossOriginIsolated)
    throw new Error('Trimo audio needs COOP/COEP and SharedArrayBuffer')
  const context = new AudioContext({
    sampleRate: options.sampleRate ?? 48_000,
    latencyHint: 'interactive',
  })
  try {
    await context.audioWorklet.addModule(workletUrl)
  } catch (error) {
    await context.close()
    throw error
  }
  const state = createTransport()
  const channel = new MessageChannel()
  const processorOptions: OutputOptions = {
    state,
    ...(options.probe && { probe: options.probe }),
    ...(options.mixerWasm && { mixerWasm: options.mixerWasm }),
  }
  const audio = new AudioWorkletNode(context, 'trimo-timeline-audio', {
    numberOfInputs: 0,
    outputChannelCount: [2],
    processorOptions,
  })
  audio.port.postMessage(channel.port1, [channel.port1])
  const worker = new Worker(new URL('./decode.worker.ts', import.meta.url), {
    type: 'module',
  })
  const command = (data: DecodeCommand, transfer: Transferable[] = []) =>
    worker.postMessage(data, transfer)
  command(
    { kind: 'connect', port: channel.port2, rate: context.sampleRate, state },
    [channel.port2]
  )
  worker.addEventListener(
    'message',
    (event: MessageEvent<{ epoch: number; uri: string; message: string }>) => {
      if (event.data.epoch === Atomics.load(state, EPOCH))
        options.onDecodeError?.(event.data)
    }
  )
  audio.connect(context.destination)
  let spans: AudioSpan[] = []
  let duration = 0
  let disposed = false

  const frameAt = (us: number) =>
    Math.max(0, Math.min(duration, framesAt(us, context.sampleRate)))
  const refill = (frame: number) => {
    Atomics.store(state, REQUESTED_FRAME, frame)
    const epoch = Atomics.add(state, EPOCH, 1) + 1
    command({ kind: 'run', epoch, frame, duration, spans })
  }

  return {
    setTimeline(timeline: EngineTimeline) {
      const frames = framesAt(timeline.durationUs, context.sampleRate)
      if (frames > 0x7fff_ffff - PCM_CAPACITY)
        throw new RangeError('Audio timeline exceeds the shared frame counter')
      duration = frames
      spans = audioSchedule(timeline, context.sampleRate).map((span) => ({
        ...span,
        uri: new URL(span.uri, document.baseURI).href,
      }))
      refill(Math.min(duration, transportFrame(state)))
    },
    play(atUs?: number) {
      const frame = atUs === undefined ? transportFrame(state) : frameAt(atUs)
      if (frame !== transportFrame(state)) refill(frame)
      Atomics.store(state, PLAYING, 1)
      return context.resume()
    },
    pause() {
      Atomics.store(state, PLAYING, 0)
    },
    seek(us: number) {
      refill(frameAt(us))
    },
    get currentTimeUs() {
      return Math.round(
        (transportFrame(state) / context.sampleRate) * 1_000_000
      )
    },
    dispose() {
      if (disposed) return Promise.resolve()
      disposed = true
      worker.terminate()
      audio.disconnect()
      audio.port.close()
      return context.close()
    },
  }
}
