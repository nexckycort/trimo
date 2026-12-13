import { describe, expect, test } from 'bun:test'
import {
  advanceScroll,
  DEFAULT_RECORDER_PREFERENCES,
  decodeRecorderPreferences,
  encodeRecorderPreferences,
  nextCountdown,
  otherQuality,
  scrollDurationMs,
} from './recorder-preferences.ts'

describe('recorder preferences', () => {
  test('saved settings decode back to the same values', () => {
    const settings = {
      ...DEFAULT_RECORDER_PREFERENCES,
      quality: '720p' as const,
      timer: 10 as const,
      grid: true,
      prompter: {
        ...DEFAULT_RECORDER_PREFERENCES.prompter,
        script: 'Hola',
        mirror: true,
      },
    }
    expect(
      decodeRecorderPreferences(encodeRecorderPreferences(settings))
    ).toEqual(settings)
  })

  test('nothing saved gives the defaults', () => {
    expect(decodeRecorderPreferences(null)).toBe(DEFAULT_RECORDER_PREFERENCES)
  })

  test('a damaged file falls back to the defaults', () => {
    expect(decodeRecorderPreferences('{"quality":')).toBe(
      DEFAULT_RECORDER_PREFERENCES
    )
  })

  test('an out-of-range value falls back to the defaults', () => {
    const settings = {
      ...DEFAULT_RECORDER_PREFERENCES,
      prompter: { ...DEFAULT_RECORDER_PREFERENCES.prompter, speed: 99 },
    }
    expect(decodeRecorderPreferences(JSON.stringify(settings))).toBe(
      DEFAULT_RECORDER_PREFERENCES
    )
  })

  test('an unknown countdown falls back to the defaults', () => {
    const settings = { ...DEFAULT_RECORDER_PREFERENCES, timer: 5 }
    expect(decodeRecorderPreferences(JSON.stringify(settings))).toBe(
      DEFAULT_RECORDER_PREFERENCES
    )
  })
})

test('the countdown cycles off, 3 s, 10 s and back to off', () => {
  expect(nextCountdown(0)).toBe(3)
  expect(nextCountdown(3)).toBe(10)
  expect(nextCountdown(10)).toBe(0)
})

test('the quality switches between 1080p and 720p', () => {
  expect(otherQuality('1080p')).toBe('720p')
  expect(otherQuality('720p')).toBe('1080p')
})

describe('scrollDurationMs', () => {
  test('scrolls 40 units per second at normal speed', () => {
    expect(scrollDurationMs(0, 400, 1)).toBe(10_000)
  })

  test('doubling the speed halves the time', () => {
    expect(scrollDurationMs(100, 500, 2)).toBe(5000)
  })

  test('takes no time when already past the end', () => {
    expect(scrollDurationMs(600, 500, 1)).toBe(0)
  })
})

describe('advanceScroll', () => {
  test('moves 40 units per second at normal speed', () => {
    expect(advanceScroll(0, 500, 1, 400)).toBe(20)
  })

  test('scales with the speed', () => {
    expect(advanceScroll(10, 1000, 2, 400)).toBe(90)
  })

  test('stops at the end of the script', () => {
    expect(advanceScroll(390, 1000, 1, 400)).toBe(400)
  })

  test('adding no time keeps the offset', () => {
    expect(advanceScroll(50, 0, 3, 400)).toBe(50)
  })
})
