import { expect, test } from 'bun:test'
import { createLoudnessMeter } from './loudness'

test('measures a 997 Hz reference tone and weights stereo channels independently', () => {
  for (const rate of [44_100, 48_000]) {
    const tone = Float32Array.from(
      { length: rate * 2 },
      (_, i) => 0.1 * Math.sin((2 * Math.PI * 997 * i) / rate)
    )
    const mono = createLoudnessMeter(1, rate)
    const stereo = createLoudnessMeter(2, rate)
    mono?.add(tone.subarray(0, rate), 0)
    mono?.add(tone.subarray(rate), 1_000_000)
    stereo?.add(
      Float32Array.from(
        { length: tone.length * 2 },
        (_, i) => tone[Math.floor(i / 2)] ?? 0
      ),
      0
    )
    expect(mono?.integratedLufs()).toBeCloseTo(-23, 1)
    expect(stereo?.integratedLufs()).toBeCloseTo(-20, 1)
  }
})

test('omits loudness when there is no complete audible block or no known mono or stereo layout', () => {
  const meter = createLoudnessMeter(2, 48_000)
  meter?.add(new Float32Array(96_000), 0)
  expect(meter?.integratedLufs()).toBeNull()
  expect(createLoudnessMeter(6, 48_000)).toBeNull()
  const short = createLoudnessMeter(1, 48_000)
  short?.add(new Float32Array(4800).fill(0.1), 0)
  expect(short?.integratedLufs()).toBeNull()
})
