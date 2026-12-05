export const SIGNAL_EPOCH = 0
export const SIGNAL_US = 1
export const UNDERRUNS = 2
export const QUANTA = 3
export const TIMINGS = 4

export type AudioProbe = {
  clock: Int32Array
  metrics: Int32Array
}
