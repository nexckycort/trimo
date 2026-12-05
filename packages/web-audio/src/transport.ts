import type { AudioProbe } from './probe.ts'
import type { PcmRing } from './ring.ts'
import type { AudioSpan } from './schedule.ts'

export const EPOCH = 0
export const REQUESTED_FRAME = 1
export const RENDER_EPOCH = 2
export const RENDERED_FRAME = 3
export const PLAYING = 4
export const PCM_CAPACITY = 32_768

export const createTransport = () =>
  new Int32Array(new SharedArrayBuffer(5 * Int32Array.BYTES_PER_ELEMENT))

export function transportFrame(state: Int32Array) {
  const epoch = Atomics.load(state, EPOCH)
  if (Atomics.load(state, RENDER_EPOCH) === epoch)
    return Atomics.load(state, RENDERED_FRAME)
  return Atomics.load(state, REQUESTED_FRAME)
}

type Run = {
  kind: 'run'
  epoch: number
  frame: number
  duration: number
  spans: AudioSpan[]
}

export type DecodeCommand =
  | { kind: 'connect'; port: MessagePort; rate: number; state: Int32Array }
  | Run

export type RenderCommand =
  | Run
  | { kind: 'ring'; epoch: number; index: number; ring: PcmRing }
  | { kind: 'silent'; epoch: number; index: number }

export type OutputOptions = {
  state: Int32Array
  mixerWasm?: WebAssembly.Module
  probe?: AudioProbe
}
