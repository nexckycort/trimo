import type { AudioProbe } from './probe.ts'
import type { PcmRing } from './ring.ts'
import type { AudioSpan } from './schedule.ts'

export const EPOCH = 0
export const REQUESTED_FRAME = 1
export const RENDER_EPOCH = 2
export const RENDERED_FRAME = 3
export const PLAYING = 4
export const LATENCY_US = 5
export const CONTEXT_FRAME = 6
export const VIDEO_HOLD = 7
export const APPLIED_UPDATE = 8
export const PCM_CAPACITY = 32_768

export const createTransport = () =>
  new Int32Array(new SharedArrayBuffer(9 * Int32Array.BYTES_PER_ELEMENT))

export function transportFrame(state: Int32Array) {
  const epoch = Atomics.load(state, EPOCH)
  if (Atomics.load(state, RENDER_EPOCH) === epoch)
    return Atomics.load(state, RENDERED_FRAME)
  return Atomics.load(state, REQUESTED_FRAME)
}

export type AudioSources = Readonly<Record<string, Blob | string>>

type Lanes = {
  epoch: number
  duration: number
  spans: AudioSpan[]
  lanes: number[]
}

export type Run = Lanes & { kind: 'run'; frame: number }
export type Update = Lanes & { kind: 'update' }

export type DecodeCommand =
  | { kind: 'connect'; port: MessagePort; rate: number; state: Int32Array }
  | ((Run | Update) & { sources: AudioSources })

export type RenderCommand =
  | Run
  | (Update & { revision: number })
  | { kind: 'ring'; epoch: number; lane: number; ring: PcmRing | undefined }
  | { kind: 'silent'; epoch: number; lane: number }

export type OutputOptions = {
  state: Int32Array
  mixerWasm?: WebAssembly.Module
  probe?: AudioProbe
}
