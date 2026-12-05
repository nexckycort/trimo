import { expect, test } from 'bun:test'
import {
  createClock,
  createFollower,
  followAudio,
  readClock,
  restartFollower,
  writeClock,
} from './clock.ts'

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

const BURST_US = 10_667
const OUTPUT_US = 20_000
const startUs = 1_000_000
const rendered = (elapsedMs: number) =>
  startUs + Math.ceil((elapsedMs * 1000) / BURST_US) * BURST_US
const audible = (elapsedMs: number) =>
  Math.max(startUs, startUs + elapsedMs * 1000 - OUTPUT_US)

test('video holds the start frame until the audio clock renders', () => {
  const follower = createFollower()
  restartFollower(follower, 1, startUs, startUs)
  expect(followAudio(follower, startUs, 30_000, 0)).toBe(startUs)
  expect(followAudio(follower, startUs, 30_000, 50)).toBe(startUs)
  expect(followAudio(follower, startUs + BURST_US, 30_000, 66)).toBe(startUs)
})

test('video follows bursty audio within two milliseconds and never steps back', () => {
  const follower = createFollower()
  restartFollower(follower, 1, startUs, startUs)
  const latencyUs = OUTPUT_US + BURST_US / 2
  const offsets = Array.from({ length: 240 }, (_, tick) => {
    const nowMs = 0.5 + tick * (1000 / 60)
    return {
      shownUs: followAudio(follower, rendered(nowMs), latencyUs, nowMs),
      audibleUs: audible(nowMs),
    }
  })
  offsets.slice(1).forEach((sample, index) => {
    expect(sample.shownUs).toBeGreaterThanOrEqual(offsets[index]!.shownUs)
  })
  offsets.slice(60).forEach((sample) => {
    expect(Math.abs(sample.shownUs - sample.audibleUs)).toBeLessThan(2_000)
  })
})

test('a jump in the audio clock snaps video to it instead of sliding', () => {
  const follower = createFollower()
  restartFollower(follower, 1, 0, 0)
  followAudio(follower, 10_000, 0, 0)
  expect(followAudio(follower, 26_667, 0, 16.667)).toBe(26_667)
  expect(followAudio(follower, 900_000, 0, 33.333)).toBe(900_000)
})

test('a latency increase does not move a playing playhead backward', () => {
  const follower = createFollower()
  restartFollower(follower, 1, 0, 0)
  const before = followAudio(follower, 100_000, 20_000, 100)
  const after = followAudio(follower, 116_667, 100_000, 116.667)
  expect(after).toBeGreaterThan(before)
})

test('video reaches the last rendered sample when playback drains', () => {
  const follower = createFollower()
  restartFollower(follower, 1, 0, 0)
  followAudio(follower, 900_000, 120_000, 900)
  followAudio(follower, 1_000_000, 120_000, 1000)
  expect(followAudio(follower, 1_000_000, 120_000, 1060, true)).toBe(940_000)
  expect(followAudio(follower, 1_000_000, 120_000, 1130, true)).toBe(1_000_000)
})
