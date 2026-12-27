import { describe, expect, test } from 'bun:test'
import {
  centerScroll,
  CHIP_WIDTH,
  edgeScroll,
  slotAt,
  slotIndexAt,
  slotLeft,
} from './slot-drag'

describe('slotAt', () => {
  test('finds the slot under the finger', () => {
    ;[0, 1, 7].forEach((index) => {
      expect(slotAt(slotLeft(index) + 1, 8)).toBe(index)
      expect(slotAt(slotLeft(index) + CHIP_WIDTH - 1, 8)).toBe(index)
    })
  })

  test('stays on the first and last slots past the ends', () => {
    expect(slotAt(-40, 8)).toBe(0)
    expect(slotAt(9999, 8)).toBe(7)
  })
})

describe('edgeScroll', () => {
  test('scrolls only near an edge, towards it', () => {
    expect(edgeScroll(200, 400, 100, 26)).toBe(100)
    expect(edgeScroll(0, 400, 100, 26)).toBeLessThan(100)
    expect(edgeScroll(400, 400, 100, 26)).toBeGreaterThan(100)
  })

  test('stops at both ends of the strip', () => {
    expect(edgeScroll(0, 400, 3, 26)).toBe(0)
    expect(edgeScroll(400, 400, 0, 3)).toBe(0)
  })
})

describe('slotIndexAt', () => {
  test('finds the slot that plays at a moment', () => {
    const starts = [0, 2_000_000, 3_000_000]
    expect(slotIndexAt(starts, 0)).toBe(0)
    expect(slotIndexAt(starts, 1_999_999)).toBe(0)
    expect(slotIndexAt(starts, 2_000_000)).toBe(1)
    expect(slotIndexAt(starts, 9_000_000)).toBe(2)
  })
})

describe('centerScroll', () => {
  test('centers a slot without going past the ends', () => {
    expect(centerScroll(0, 400, 26)).toBe(0)
    expect(centerScroll(10, 400, 26)).toBe(slotLeft(10) + CHIP_WIDTH / 2 - 200)
    expect(centerScroll(25, 400, 26)).toBe(slotLeft(25) + CHIP_WIDTH + 16 - 400)
  })
})
