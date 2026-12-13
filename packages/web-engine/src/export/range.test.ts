import { expect, test } from 'bun:test'
import { resolveRange } from './range.ts'
import { frameCount, frameTiming, frameTimeUs } from './timing.ts'
test('range keeps source and output clocks separate', () => {
  const range = resolveRange(8_000_000, {
    startUs: 2_250_000,
    endUs: 3_500_000,
  })
  const duration = range.endUs - range.startUs
  expect(frameCount(duration, 12)).toBe(15)
  expect(frameTiming(0, 12, duration).timestamp).toBe(0)
  expect(range.startUs + frameTimeUs(0, 12)).toBe(2_250_000)
  const last = frameTiming(14, 12, duration)
  expect(last.timestamp + last.duration).toBe(duration)
})
test('invalid bounds are rejected before starting a worker', () => {
  expect(resolveRange(10)).toEqual({ startUs: 0, endUs: 10 })
  for (const range of [
    { startUs: -1, endUs: 2 },
    { startUs: 2, endUs: 2 },
    { startUs: 0, endUs: 11 },
    { startUs: 0.5, endUs: 10 },
  ])
    expect(() => resolveRange(10, range)).toThrow()
})
