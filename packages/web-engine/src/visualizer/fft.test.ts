import { expect, test } from 'bun:test'
import { createSpectrum, FFT_SIZE } from './fft.ts'

const tone = (hertz: number, rate: number, amplitude: number) =>
  Float32Array.from(
    { length: FFT_SIZE },
    (_, index) => amplitude * Math.sin((2 * Math.PI * hertz * index) / rate)
  )

test('a sine peaks in its own bin with its own amplitude', () => {
  const rate = 48_000
  const bin = 64
  const magnitudes = createSpectrum()(
    tone((bin * rate) / FFT_SIZE, rate, 0.5),
    0
  )
  const peak = magnitudes.reduce(
    (best, value, index) => (value > magnitudes[best]! ? index : best),
    0
  )
  expect(peak).toBe(bin)
  expect(magnitudes[peak]).toBeGreaterThan(0.45)
  expect(magnitudes[peak]).toBeLessThan(0.55)
  expect(magnitudes[bin + 12]).toBeLessThan(0.01)
})

test('short or silent input reads as zeros', () => {
  const magnitudes = createSpectrum()(new Float32Array(10), 0)
  expect(Math.max(...magnitudes)).toBe(0)
})
