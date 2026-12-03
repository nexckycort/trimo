import { describe, expect, test } from 'bun:test'
import { formatTimecode } from '@trimo/core'
import { formatTimecodeWorklet, pxToUs, usToPx } from './geometry'

describe('timeline geometry', () => {
  test('px and µs convert back and forth', () => {
    expect(pxToUs(usToPx(2_500_000, 60), 60)).toBeCloseTo(2_500_000)
  })

  test('the worklet timecode matches the core one', () => {
    ;[0, 999_999, 61_000_000, 3_599_000_000].forEach((us) =>
      expect(formatTimecodeWorklet(us)).toBe(formatTimecode(us))
    )
  })
})
