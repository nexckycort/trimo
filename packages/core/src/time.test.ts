import { describe, expect, test } from 'bun:test'
import { formatTimecode, secondsToUs } from './time.ts'

describe('formatTimecode', () => {
  test('shows minutes and seconds', () => {
    expect(formatTimecode(secondsToUs(75.9))).toBe('01:15')
    expect(formatTimecode(0)).toBe('00:00')
  })
})
