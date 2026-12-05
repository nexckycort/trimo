import { tsMixer } from './mixer.ts'
import { QUANTA, SIGNAL_EPOCH, SIGNAL_US, TIMINGS, UNDERRUNS } from './probe.ts'
import { READ, WRITTEN, type PcmRing } from './ring.ts'
import type { AudioSpan } from './schedule.ts'
import {
  CONTEXT_FRAME,
  EPOCH,
  PLAYING,
  RENDER_EPOCH,
  RENDERED_FRAME,
  VIDEO_HOLD,
  type OutputOptions,
  type RenderCommand,
} from './transport.ts'
import { MAX_FRAMES, wasmMixer } from './wasm-mixer.ts'

declare const sampleRate: number
declare const currentFrame: number
declare const registerProcessor: (
  name: string,
  processor: typeof TimelineAudio
) => void
declare class AudioWorkletProcessor {
  readonly port: MessagePort
}

type Lane = {
  id: number
  span: AudioSpan
  ring: PcmRing | undefined
  silent: boolean
}

const MAX_HOLD_SECONDS = 0.3

class TimelineAudio extends AudioWorkletProcessor {
  private state
  private probe
  private mixer
  private epoch = -1
  private frame = 0
  private end = 0
  private started = false
  private ramp = 0
  private next = 0
  private lanes: Lane[] = []
  private active: Lane[] = []
  private count = 0
  private held = 0

  constructor(options: { processorOptions: OutputOptions }) {
    super()
    this.state = options.processorOptions.state
    this.probe = options.processorOptions.probe
    this.mixer = options.processorOptions.mixerWasm
      ? wasmMixer(options.processorOptions.mixerWasm)
      : tsMixer(MAX_FRAMES)
    this.port.addEventListener(
      'message',
      (event: MessageEvent<MessagePort>) => {
        event.data.addEventListener(
          'message',
          (command: MessageEvent<RenderCommand>) => this.receive(command.data)
        )
        event.data.start()
      },
      { once: true }
    )
    this.port.start()
  }

  private receive(message: RenderCommand) {
    if (message.epoch !== Atomics.load(this.state, EPOCH)) return
    if (message.kind === 'run' || message.kind === 'update') {
      const previous = message.kind === 'update' ? this.lanes : []
      this.lanes = message.spans.map((span, index) => {
        const id = message.lanes[index] ?? -1
        const kept = previous.find((lane) => lane.id === id)
        if (!kept) return { id, span, ring: undefined, silent: false }
        kept.span = span
        return kept
      })
      this.active = this.lanes.slice()
      this.end = message.duration
      this.count = 0
      this.next = 0
      if (message.kind === 'update') return
      this.epoch = message.epoch
      this.frame = message.frame
      this.started = false
      return
    }
    const lane = this.lanes.find((candidate) => candidate.id === message.lane)
    if (!lane) return
    if (message.kind === 'ring') lane.ring = message.ring
    if (message.kind === 'silent') {
      lane.silent = true
      lane.ring = undefined
    }
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]) {
    const left = outputs[0]?.[0]
    const right = outputs[0]?.[1]
    if (
      !left ||
      !right ||
      this.frame >= this.end ||
      this.epoch !== Atomics.load(this.state, EPOCH)
    )
      return true
    if (Atomics.load(this.state, PLAYING) === 0) {
      this.started = false
      this.held = 0
      return true
    }
    const began = this.probe ? Atomics.load(this.probe.clock, 0) : 0
    const last = Math.min(this.end, this.frame + left.length)
    while (this.next < this.lanes.length) {
      const lane = this.lanes[this.next]
      if (!lane || lane.span.start >= last) break
      if (lane.span.end > this.frame) this.active[this.count++] = lane
      this.next++
    }
    if (!this.started) {
      if (
        Atomics.load(this.state, VIDEO_HOLD) !== 0 &&
        this.held < sampleRate * MAX_HOLD_SECONDS
      ) {
        this.held += left.length
        return true
      }
      for (let i = 0; i < this.count; i++) {
        const lane = this.active[i]
        if (!lane || lane.silent) continue
        const required = Math.min(
          lane.span.end,
          Math.max(this.frame, lane.span.start) + 1024
        )
        if (!lane.ring || Atomics.load(lane.ring.state, WRITTEN) < required)
          return true
      }
      this.started = true
      this.held = 0
      this.ramp = Math.round(sampleRate * 0.003)
    }

    let starved = false
    this.mixer.reset(left.length)
    for (let i = this.count - 1; i >= 0; i--) {
      const lane = this.active[i]
      if (!lane || lane.span.end <= this.frame || lane.silent) {
        if (lane) lane.ring = undefined
        const tail = this.active[--this.count]
        if (tail) this.active[i] = tail
        continue
      }
      if (!lane.ring) {
        starved = true
        continue
      }
      const end = Math.min(last, lane.span.end)
      const written = Math.min(end, Atomics.load(lane.ring.state, WRITTEN))
      if (written < end) starved = true
      this.mixer.add(
        lane.ring,
        lane.span,
        Math.max(this.frame, lane.span.start),
        written,
        this.frame
      )
      Atomics.store(lane.ring.state, READ, end)
    }
    this.mixer.output(left, right)
    if (this.ramp > 0) {
      const length = Math.round(sampleRate * 0.003)
      for (let i = 0; i < left.length && this.ramp > 0; i++) {
        const gain = 1 - this.ramp-- / length
        left[i] = (left[i] ?? 0) * gain
        right[i] = (right[i] ?? 0) * gain
      }
    }
    if (this.probe) this.record(left, right, began, starved)
    this.frame = last
    Atomics.store(this.state, CONTEXT_FRAME, currentFrame + left.length)
    Atomics.store(this.state, RENDERED_FRAME, last)
    Atomics.store(this.state, RENDER_EPOCH, this.epoch)
    return true
  }
  private record(
    left: Float32Array,
    right: Float32Array,
    began: number,
    starved: boolean
  ) {
    if (!this.probe) return
    const end = Atomics.load(this.probe.clock, 0)
    const metrics = this.probe.metrics
    const index = Atomics.add(metrics, QUANTA, 1) + TIMINGS
    if (index < metrics.length) metrics[index] = end - began
    if (starved) Atomics.add(metrics, UNDERRUNS, 1)
    if (Atomics.load(metrics, SIGNAL_EPOCH) === this.epoch) return
    for (let i = 0; i < left.length; i++) {
      if (Math.max(Math.abs(left[i] ?? 0), Math.abs(right[i] ?? 0)) <= 1e-6)
        continue
      Atomics.store(metrics, SIGNAL_US, end)
      Atomics.store(metrics, SIGNAL_EPOCH, this.epoch)
      return
    }
  }
}

registerProcessor('trimo-timeline-audio', TimelineAudio)
