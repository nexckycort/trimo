import { describe, expect, test } from 'bun:test'
import {
  formatRecordingTime,
  formatSpeed,
  nextTimer,
  scrollDurationMs,
} from './recorder-math'

describe('scrollDurationMs', () => {
  test('scrolls 40 dp per second at normal speed', () => {
    expect(scrollDurationMs(0, 400, 1)).toBe(10_000)
  })

  test('doubling the speed halves the time', () => {
    expect(scrollDurationMs(100, 500, 2)).toBe(5000)
  })

  test('takes no time when already past the end', () => {
    expect(scrollDurationMs(600, 500, 1)).toBe(0)
  })
})

describe('nextTimer', () => {
  test('cycles off, 3 s, 10 s and back to off', () => {
    expect(nextTimer(0)).toBe(3)
    expect(nextTimer(3)).toBe(10)
    expect(nextTimer(10)).toBe(0)
  })
})

describe('formatRecordingTime', () => {
  test('shows minutes and seconds', () => {
    expect(formatRecordingTime(7.9)).toBe('00:07')
    expect(formatRecordingTime(125)).toBe('02:05')
  })

  test('adds hours after an hour', () => {
    expect(formatRecordingTime(3723)).toBe('1:02:03')
  })

  test('never goes below zero', () => {
    expect(formatRecordingTime(-1)).toBe('00:00')
  })
})

test('formatSpeed shows one decimal and a multiplier', () => {
  expect(formatSpeed(1.25)).toBe('1.3×')
})
