const SHELF_48K = {
  b: [1.53512485958697, -2.69169618940638, 1.19839281085285],
  a: [1, -1.69065929318241, 0.73248077421585],
} as const

const HIGH_PASS_48K = {
  b: [1, -2, 1],
  a: [1, -1.99004745483398, 0.99007225036621],
} as const

const ABSOLUTE_GATE = 10 ** ((-70 + 0.691) / 10)

export const createLoudnessMeter = (channels: number, rate: number) => {
  if (channels !== 1 && channels !== 2) return null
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
  const hops = new Float64Array(4)
  const hopFrames = Math.round(rate / 10)
  const aboveAbsoluteGate: number[] = []
  let hopCount = 0
  let frameCount = 0
  let power = 0
  let lastEndUs: number | undefined
  return {
    add(samples: Float32Array, startUs: number) {
      if (
        lastEndUs !== undefined &&
        Math.abs(lastEndUs - startUs) > 2e6 / rate
      ) {
        hopCount = 0
        frameCount = 0
        power = 0
        filters.forEach((filter) => filter.reset())
      }
      for (let offset = 0; offset < samples.length; offset += channels) {
        for (let channel = 0; channel < channels; channel += 1)
          power += filters[channel]!.process(samples[offset + channel]!) ** 2
        frameCount += 1
        if (frameCount < hopFrames) continue
        hops[hopCount % hops.length] = power
        hopCount += 1
        frameCount = 0
        power = 0
        if (hopCount < hops.length) continue
        const block =
          (hops[0]! + hops[1]! + hops[2]! + hops[3]!) /
          (hopFrames * hops.length)
        if (block > ABSOLUTE_GATE) aboveAbsoluteGate.push(block)
      }
      lastEndUs = startUs + (samples.length * 1e6) / (channels * rate)
    },
    integratedLufs() {
      if (aboveAbsoluteGate.length === 0) return null
      const absoluteMean = average(aboveAbsoluteGate)
      const gated = aboveAbsoluteGate.filter(
        (value) => value > absoluteMean / 10
      )
      return Math.round((-0.691 + 10 * Math.log10(average(gated))) * 100) / 100
    },
  }
}

const average = (values: number[]) =>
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
