import { describe, expect, test } from 'bun:test'
import { SPEED_PRESETS } from '@trimo/core'
import {
  formatSpeed,
  positionToSpeed,
  SLIDER_MAX_SPEED,
  SLIDER_MIN_SPEED,
  speedToPosition,
} from './speed-math'

describe('speed slider', () => {
  test('puts 1× in the middle of a 0.25×–4× range', () => {
    expect(speedToPosition(1)).toBe(0)
    expect(speedToPosition(SLIDER_MIN_SPEED)).toBeCloseTo(
      -speedToPosition(SLIDER_MAX_SPEED)
    )
  })

  test('round-trips every preset', () => {
    SPEED_PRESETS.forEach((speed) =>
      expect(positionToSpeed(speedToPosition(speed))).toBe(speed)
    )
  })

  test('clamps speeds set elsewhere to the slider ends', () => {
    expect(positionToSpeed(speedToPosition(0.1))).toBe(SLIDER_MIN_SPEED)
    expect(positionToSpeed(speedToPosition(10))).toBe(SLIDER_MAX_SPEED)
  })

  test('formats without trailing zeros', () => {
    expect(formatSpeed(2)).toBe('2×')
    expect(formatSpeed(0.25)).toBe('0.25×')
    expect(formatSpeed(1.5)).toBe('1.5×')
  })
})
