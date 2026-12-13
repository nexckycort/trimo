const taps = 16
const phases = [0.25, 0.5, 0.75].map((fraction) => {
  const coefficients = Array.from({ length: taps }, (_, index) => {
    const x = index - (taps / 2 - 1) - fraction
    const sinc = Math.sin(Math.PI * x) / (Math.PI * x)
    return (
      sinc *
      (0.42 +
        0.5 * Math.cos((Math.PI * x) / 8) +
        0.08 * Math.cos((Math.PI * x) / 4))
    )
  })
  const gain = coefficients.reduce((sum, value) => sum + value, 0)
  return coefficients.map((value) => value / gain)
})

export const createTruePeak = () => {
  const history = new Float32Array(taps * 2)
  let cursor = 0
  let peak = 0
  const add = (sample: number) => {
    history[cursor] = sample
    history[cursor + taps] = sample
    cursor = (cursor + 1) % taps
    peak = Math.max(peak, Math.abs(sample))
    for (const phase of phases) {
      let interpolated = 0
      for (let i = 0; i < taps; i++)
        interpolated += phase[i]! * history[cursor + i]!
      peak = Math.max(peak, Math.abs(interpolated))
    }
  }
  return {
    add,
    finish() {
      for (let i = 0; i < taps; i++) add(0)
      return peak
    },
  }
}
