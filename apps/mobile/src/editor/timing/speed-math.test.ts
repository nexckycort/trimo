import { describe, expect, test } from 'bun:test'
import { MAX_SPEED, MIN_SPEED, SPEED_PRESETS } from '@trimo/core'
import {
  formatSpeed,
  formatSpeedPosition,
  positionToSpeed,
  speedToPosition,
} from './speed-math'

describe('speed slider', () => {
  test('the slider ends are the slowest and fastest speeds', () => {
    expect(positionToSpeed(-1)).toBe(MIN_SPEED)
    expect(positionToSpeed(1)).toBe(MAX_SPEED)
  })

  test('the middle of the slider is normal speed', () => {
    expect(speedToPosition(1)).toBe(0)
    expect(positionToSpeed(0)).toBe(1)
  })

  test('every preset survives a round trip through the slider', () => {
    expect(
      SPEED_PRESETS.map((speed) => positionToSpeed(speedToPosition(speed)))
    ).toEqual([...SPEED_PRESETS])
  })

  test('speeds read without trailing zeros', () => {
    expect([0.25, 1, 1.5, 10].map(formatSpeed)).toEqual([
      '0.25×',
      '1×',
      '1.5×',
      '10×',
    ])
    expect(formatSpeedPosition(Math.log10(2))).toBe('2×')
  })
})
