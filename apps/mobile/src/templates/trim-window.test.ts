import { describe, expect, test } from 'bun:test'
import {
  formatTrimTime,
  MIN_WINDOW,
  startAt,
  windowLeft,
  windowSize,
} from './trim-window'

const range = { lengthUs: 2_000_000, maxInUs: 6_000_000 }

describe('the trim window', () => {
  test('covers its share of the video', () => {
    expect(windowSize(range, 400)).toBe(100)
    expect(windowLeft(0, range, 400)).toBe(0)
    expect(windowLeft(6_000_000, range, 400)).toBe(300)
  })

  test('stays wide enough to grab in a long video, and reaches its end', () => {
    const long = { lengthUs: 500_000, maxInUs: 600_000_000 }

    expect(windowSize(long, 400)).toBe(MIN_WINDOW)
    expect(startAt(400 - MIN_WINDOW, long, 400)).toBe(long.maxInUs)
  })

  test('turns its position back into the start, inside the video', () => {
    expect(startAt(windowLeft(1_500_000, range, 400), range, 400)).toBe(
      1_500_000
    )
    expect(startAt(-50, range, 400)).toBe(0)
    expect(startAt(900, range, 400)).toBe(6_000_000)
  })

  test('starts at the beginning before it has a width', () => {
    expect(startAt(10, range, 0)).toBe(0)
  })
})

describe('formatTrimTime', () => {
  test('shows minutes and tenths of a second', () => {
    expect(formatTrimTime(0)).toBe('0:00.0')
    expect(formatTrimTime(9_960_000)).toBe('0:09.9')
    expect(formatTrimTime(75_340_000)).toBe('1:15.3')
  })
})
