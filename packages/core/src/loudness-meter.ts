import { createTruePeak } from './true-peak.ts'

const SHELF_48K = {
  b: [1.53512485958697, -2.69169618940638, 1.19839281085285],
  a: [1, -1.69065929318241, 0.73248077421585],
} as const

const HIGH_PASS_48K = {
  b: [1, -2, 1],
  a: [1, -1.99004745483398, 0.99007225036621],
} as const

const ABSOLUTE_GATE = 10 ** ((-70 + 0.691) / 10)

export type LoudnessReading = {
  integratedLufs: number | null
  loudnessRangeLu: number | null
  truePeakDbtp: number | null
}

export const createLoudnessMeter = (
  channels: number,
  rate: number,
  onMomentary?: (lufs: number, endFrame: number) => void
) => {
  const weights = CHANNEL_WEIGHTS[channels]
  const filters = Array.from({ length: channels }, () => {
    const shelf = biquad(SHELF_48K, rate)
    const highPass = biquad(HIGH_PASS_48K, rate)
    return {
      process: (sample: number) => highPass.process(shelf.process(sample)),
      reset: () => {
        shelf.reset()
        highPass.reset()
      },
    }
  })
  const peaks = Array.from({ length: channels }, createTruePeak)
  const hops = new Float64Array(30)
  const hopFrames = Math.round(rate / 10)
  const blocks: number[] = []
  const shortTerm: number[] = []
  const state = {
    totalFrames: 0,
    hopCount: 0,
    frameCount: 0,
    power: 0,
    lastEndUs: -1,
  }
  const record = (length: number, target: number[], endFrame?: number) => {
    if (state.hopCount < length) return
    let sum = 0
    for (let i = 1; i <= length; i++)
      sum += hops[(state.hopCount - i) % hops.length]!
    const mean = sum / (hopFrames * length)
    if (mean > ABSOLUTE_GATE) {
      target.push(mean)
      if (endFrame !== undefined)
        onMomentary?.(-0.691 + 10 * Math.log10(mean), endFrame)
    }
  }
  return {
    add(samples: Float32Array, startUs?: number) {
      if (
        startUs !== undefined &&
        state.lastEndUs >= 0 &&
        Math.abs(state.lastEndUs - startUs) > 2e6 / rate
      ) {
        state.hopCount = 0
        state.frameCount = 0
        state.power = 0
        filters.forEach((filter) => filter.reset())
      }
      for (let offset = 0; offset < samples.length; offset += channels) {
        for (let channel = 0; channel < channels; channel++) {
          const sample = samples[offset + channel]!
          peaks[channel]!.add(sample)
          if (weights)
            state.power +=
              weights[channel]! * filters[channel]!.process(sample) ** 2
        }
        if (++state.frameCount < hopFrames) continue
        hops[state.hopCount++ % hops.length] = state.power
        record(4, blocks, state.totalFrames + offset / channels + 1)
        record(30, shortTerm)
        state.frameCount = 0
        state.power = 0
      }
      state.totalFrames += samples.length / channels
      if (startUs !== undefined)
        state.lastEndUs = startUs + (samples.length * 1e6) / (channels * rate)
    },
    finish(): LoudnessReading {
      const integrated = gated(blocks, 10)
      const range = gated(shortTerm, 100).sort((a, b) => a - b)
      const percentile = (p: number) =>
        range[Math.round((range.length - 1) * p)]!
      const peak = Math.max(0, ...peaks.map((meter) => meter.finish()))
      return {
        integratedLufs: integrated.length
          ? -0.691 + 10 * Math.log10(average(integrated))
          : null,
        loudnessRangeLu: range.length
          ? 10 * Math.log10(percentile(0.95) / percentile(0.1))
          : null,
        truePeakDbtp: peak > 0 ? 20 * Math.log10(peak) : null,
      }
    },
  }
}

const CHANNEL_WEIGHTS: Record<number, readonly number[]> = {
  1: [1],
  2: [1, 1],
  6: [1, 1, 1, 0, 1.41, 1.41],
  8: [1, 1, 1, 0, 1.41, 1.41, 1.41, 1.41],
}

const gated = (values: readonly number[], ratio: number) => {
  if (values.length === 0) return []
  const threshold = average(values) / ratio
  return values.filter((value) => value > threshold)
}

const average = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length

const biquad = (
  table: {
    b: readonly [number, number, number]
    a: readonly [number, number, number]
  },
  rate: number
) => {
  const plus = 1 + rate / 48_000
  const minus = 1 - rate / 48_000
  const remap = ([a, b, c]: readonly [number, number, number]) =>
    [
      a * plus ** 2 + b * plus * minus + c * minus ** 2,
      2 * (a + c) * plus * minus + b * (plus ** 2 + minus ** 2),
      a * minus ** 2 + b * plus * minus + c * plus ** 2,
    ] as const
  const b = remap(table.b)
  const a = remap(table.a)
  const b0 = b[0] / a[0]
  const b1 = b[1] / a[0]
  const b2 = b[2] / a[0]
  const a1 = a[1] / a[0]
  const a2 = a[2] / a[0]
  let z1 = 0
  let z2 = 0
  return {
    process(sample: number) {
      const weighted = b0 * sample + z1
      z1 = b1 * sample - a1 * weighted + z2
      z2 = b2 * sample - a2 * weighted
      return weighted
    },
    reset() {
      z1 = 0
      z2 = 0
    },
  }
}
