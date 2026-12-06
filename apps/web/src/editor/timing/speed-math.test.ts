import { describe, expect, test } from 'bun:test'
import { MAX_SPEED, MIN_SPEED, SPEED_PRESETS } from '@trimo/core'
import { formatSpeed, positionToSpeed, speedToPosition } from './speed-math'

describe('speed slider', () => {
  test('puts 1× in the middle of the supported range', () => {
    expect(speedToPosition(1)).toBe(0)
    expect(speedToPosition(MIN_SPEED)).toBeCloseTo(-speedToPosition(MAX_SPEED))
  })

  test('round-trips every preset', () => {
    SPEED_PRESETS.forEach((speed) =>
      expect(positionToSpeed(speedToPosition(speed))).toBe(speed)
    )
  })

  test('shows speeds from mobile at the ends of the slider', () => {
    expect(positionToSpeed(speedToPosition(0.1))).toBe(0.1)
    expect(positionToSpeed(speedToPosition(10))).toBe(10)
  })

  test('formats without trailing zeros', () => {
    expect(formatSpeed(2)).toBe('2×')
    expect(formatSpeed(0.25)).toBe('0.25×')
    expect(formatSpeed(1.5)).toBe('1.5×')
  })
})
