import type { EngineTimeline } from '@trimo/core'
import type { AudioProbe } from './probe.ts'
import {
  audioSchedule,
  framesAt,
  reuseLanes,
  type AudioSpan,
} from './schedule.ts'
import {
  createTransport,
  EPOCH,
  LATENCY_US,
  PCM_CAPACITY,
  PLAYING,
  REQUESTED_FRAME,
  transportFrame,
  type AudioSources,
  type DecodeCommand,
  type OutputOptions,
} from './transport.ts'
import workletUrl from './worklet.ts?worker&url'

export type { AudioProbe } from './probe.ts'

type AudioEngineOptions = {
  state?: Int32Array
  sampleRate?: number
  probe?: AudioProbe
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
  const state = options.state ?? createTransport()
  const channel = new MessageChannel()
  const processorOptions: OutputOptions = {
    state,
    ...(options.probe && { probe: options.probe }),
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
  const output = context.createGain()
  audio.connect(output).connect(context.destination)
  let analyser: AnalyserNode | undefined
  const publishLatency = () => {
    const averageBufferedSeconds = context.baseLatency / 2
    const audibleDelay = (context.outputLatency || 0) + averageBufferedSeconds
    Atomics.store(state, LATENCY_US, Math.round(audibleDelay * 1e6))
  }
  context.addEventListener('statechange', publishLatency)
  const latencyTimer = setInterval(publishLatency, 1000)
  let spans: AudioSpan[] = []
  let lanes: number[] = []
  let sources: AudioSources = {}
  let nextLane = 0
  let duration = 0
  let running = false
  let disposed = false

  const frameAt = (us: number) =>
    Math.max(0, Math.min(duration, framesAt(us, context.sampleRate)))
  const refill = (frame: number) => {
    Atomics.store(state, REQUESTED_FRAME, frame)
    const epoch = Atomics.add(state, EPOCH, 1) + 1
    lanes = spans.map(() => nextLane++)
    running = true
    command({ kind: 'run', epoch, frame, duration, spans, lanes, sources })
  }

  return {
    context,
    setTimeline(timeline: EngineTimeline, previewSources: AudioSources = {}) {
      const frames = framesAt(timeline.durationUs, context.sampleRate)
      if (frames > 0x7fff_ffff - PCM_CAPACITY)
        throw new RangeError('Audio timeline exceeds the shared frame counter')
      duration = frames
      const next = audioSchedule(timeline, context.sampleRate)
      const resolved: AudioSources = Object.fromEntries(
        next.map((span) => [
          span.uri,
          previewSources[span.uri] ?? new URL(span.uri, document.baseURI).href,
        ])
      )
      const replaced = new Set(
        next
          .map((span) => span.uri)
          .filter((uri) => uri in sources && sources[uri] !== resolved[uri])
      )
      const kept = reuseLanes(
        spans,
        next,
        transportFrame(state),
        context.sampleRate,
        replaced
      )
      lanes = kept.map((index) => lanes[index] ?? nextLane++)
      spans = next
      sources = resolved
      if (!running) {
        refill(Math.min(duration, transportFrame(state)))
        return
      }
      command({
        kind: 'update',
        epoch: Atomics.load(state, EPOCH),
        duration,
        spans,
        lanes,
        sources,
      })
    },
    play(atUs?: number, token = 1) {
      const frame = atUs === undefined ? transportFrame(state) : frameAt(atUs)
      if (frame !== transportFrame(state)) refill(frame)
      Atomics.store(state, PLAYING, token)
      publishLatency()
      return context.resume()
    },
    readSpectrum(target: Uint8Array<ArrayBuffer>) {
      if (
        disposed ||
        !Atomics.load(state, PLAYING) ||
        context.state !== 'running'
      ) {
        target.fill(0)
        return false
      }
      if (!analyser) {
        analyser = context.createAnalyser()
        analyser.fftSize = 256
        analyser.smoothingTimeConstant = 0.65
        audio.connect(analyser)
      }
      analyser.getByteFrequencyData(target)
      return true
    },
    setMuted(muted: boolean) {
      output.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, 0.005)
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
      clearInterval(latencyTimer)
      context.removeEventListener('statechange', publishLatency)
      worker.terminate()
      analyser?.disconnect()
      audio.disconnect()
      output.disconnect()
      audio.port.close()
      return context.close()
    },
  }
}
