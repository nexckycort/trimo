import { describe, expect, test } from 'bun:test'
import { formatSlotDuration } from './slot-duration'

describe('formatSlotDuration', () => {
  test('shows tenths of a second', () => {
    expect(formatSlotDuration(200_000)).toBe('0.2s')
    expect(formatSlotDuration(3_049_000)).toBe('3.0s')
  })
})
