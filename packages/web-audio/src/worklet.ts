import { tsMixer } from './mixer.ts'
import { READ, WRITTEN, type PcmRing } from './ring.ts'
import type { AudioSpan } from './schedule.ts'
import {
  EPOCH,
  PLAYING,
  RENDER_EPOCH,
  RENDERED_FRAME,
  type OutputOptions,
  type RenderCommand,
} from './transport.ts'
import { MAX_FRAMES, wasmMixer } from './wasm-mixer.ts'

declare const sampleRate: number
declare const registerProcessor: (
  name: string,
  processor: typeof TimelineAudio
) => void
declare class AudioWorkletProcessor {
  readonly port: MessagePort
}

type Lane = { span: AudioSpan; ring: PcmRing | undefined; silent: boolean }

class TimelineAudio extends AudioWorkletProcessor {
  private state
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

  constructor(options: { processorOptions: OutputOptions }) {
    super()
    this.state = options.processorOptions.state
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
    if (message.kind === 'run') {
      this.epoch = message.epoch
      this.frame = message.frame
      this.end = message.duration
      this.lanes = message.spans.map((span) => ({
        span,
        ring: undefined,
        silent: false,
      }))
      this.active = this.lanes.slice()
      this.count = 0
      this.next = 0
      this.started = false
      return
    }
    const lane = this.lanes[message.index]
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
      return true
    }
    const last = Math.min(this.end, this.frame + left.length)
    while (this.next < this.lanes.length) {
      const lane = this.lanes[this.next]
      if (!lane || lane.span.start >= last) break
      if (lane.span.end > this.frame) this.active[this.count++] = lane
      this.next++
    }
    if (!this.started) {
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
      this.ramp = Math.round(sampleRate * 0.003)
    }

    this.mixer.reset(left.length)
    for (let i = this.count - 1; i >= 0; i--) {
      const lane = this.active[i]
      if (!lane || lane.span.end <= this.frame || lane.silent) {
        if (lane) lane.ring = undefined
        const tail = this.active[--this.count]
        if (tail) this.active[i] = tail
        continue
      }
      if (!lane.ring) continue
      const end = Math.min(last, lane.span.end)
      const written = Math.min(end, Atomics.load(lane.ring.state, WRITTEN))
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
    this.frame = last
    Atomics.store(this.state, RENDERED_FRAME, last)
    Atomics.store(this.state, RENDER_EPOCH, this.epoch)
    return true
  }
}

registerProcessor('trimo-timeline-audio', TimelineAudio)
