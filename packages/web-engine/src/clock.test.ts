import { expect, test } from 'bun:test'
import { createClock, readClock, writeClock } from './clock.ts'

test('the shared clock preserves microseconds over the 32-bit boundary', () => {
  const clock = createClock()
  expect(readClock(clock, 0)).toBe(0)
  writeClock(clock, 3_000_000_123)
  expect(readClock(clock, 0)).toBe(3_000_000_123)
  writeClock(clock, 5_400_000_678)
  expect(readClock(clock, 0)).toBe(5_400_000_678)
})

test('a reader keeps the previous microsecond position during a partial write', () => {
  const clock = createClock()
  Atomics.store(clock, 0, 1)
  Atomics.store(clock, 1, 2_000_000)
  expect(readClock(clock, 1_000_000)).toBe(1_000_000)
  Atomics.store(clock, 0, 2)
  expect(readClock(clock, 1_000_000)).toBe(2_000_000)
})
