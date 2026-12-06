import { describe, expect, test } from 'bun:test'
import {
  formatRecordedTime,
  pauseClock,
  recordedMs,
  resumeClock,
  startClock,
} from './recording-clock'

describe('recording clock', () => {
  test('counts the time since the start', () => {
    expect(recordedMs(startClock(1_000), 3_500)).toBe(2_500)
  })

  test('stops counting while paused and skips the pause after resuming', () => {
    const paused = pauseClock(startClock(0), 2_000)
    expect(recordedMs(paused, 9_000)).toBe(2_000)
    expect(pauseClock(paused, 5_000)).toBe(paused)
    const resumed = resumeClock(paused, 5_000)
    expect(recordedMs(resumed, 6_000)).toBe(3_000)
    expect(resumeClock(resumed, 7_000)).toBe(resumed)
  })

  test('formats minutes and seconds, adding hours only when needed', () => {
    expect(formatRecordedTime(0)).toBe('00:00')
    expect(formatRecordedTime(65_900)).toBe('01:05')
    expect(formatRecordedTime(3_725_000)).toBe('1:02:05')
  })
})
