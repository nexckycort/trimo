import { describe, expect, test } from 'bun:test'
import { formatCueTime, formatTimecode, secondsToUs } from './time.ts'

describe('formatTimecode', () => {
  test('shows minutes and seconds', () => {
    expect(formatTimecode(secondsToUs(75.9))).toBe('01:15')
    expect(formatTimecode(0)).toBe('00:00')
  })
})

describe('formatCueTime', () => {
  test('shows milliseconds for cues on millisecond boundaries', () => {
    expect(formatCueTime(1_500_000)).toBe('00:01.500')
    expect(formatCueTime(0)).toBe('00:00.000')
  })

  test('keeps all six digits for sub-millisecond cues', () => {
    expect(formatCueTime(61_000_001)).toBe('01:01.000001')
  })
})
