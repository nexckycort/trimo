import { expect, test } from 'bun:test'
import { formatTimecode, frameOf } from './timecode'

test('the timecode shows minutes, seconds and the frame within the second', () => {
  expect(formatTimecode(0, 30)).toBe('00:00:00')
  expect(formatTimecode(12_533_333, 30)).toBe('00:12:16')
  expect(formatTimecode(61_000_000, 25)).toBe('01:01:00')
})

test('hours appear only past the first hour', () => {
  expect(formatTimecode(3_723_000_000, 30)).toBe('1:02:03:00')
})

test('a frame boundary reached by rounding counts as that frame', () => {
  expect(frameOf(1_000_000 / 3, 30)).toBe(10)
  expect(frameOf(-5, 30)).toBe(0)
})
