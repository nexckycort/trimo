import { describe, expect, test } from 'bun:test'
import {
  estimateGifBytes,
  gifCentiseconds,
  gifFrameCount,
  gifMaxDurationUs,
  gifSize,
} from './export-gif.ts'

const landscape = { width: 1920, height: 1080, fps: 30 }
const portrait = { width: 1080, height: 1920, fps: 30 }

describe('gifSize', () => {
  test('keeps the canvas aspect with even sides', () => {
    expect(gifSize(landscape, 480)).toEqual({ width: 480, height: 270 })
    expect(gifSize(portrait, 480)).toEqual({ width: 480, height: 854 })
    expect(gifSize({ width: 1000, height: 333, fps: 30 }, 321)).toEqual({
      width: 322,
      height: 106,
    })
  })
})

describe('gifFrameCount', () => {
  test('rounds a duration to whole frames and never returns none', () => {
    expect(gifFrameCount(2_000_000, 15)).toBe(30)
    expect(gifFrameCount(2_040_000, 15)).toBe(31)
    expect(gifFrameCount(1, 15)).toBe(1)
  })
})

describe('gifCentiseconds', () => {
  test('delays add up to the real duration despite rounding', () => {
    for (const fps of [10, 15, 20]) {
      const total = Array.from({ length: fps * 4 }, (_, frame) =>
        gifCentiseconds(frame, fps)
      ).reduce((sum, delay) => sum + delay, 0)
      expect(total).toBe(400)
    }
    expect([0, 1, 2].map((frame) => gifCentiseconds(frame, 15))).toEqual([
      7, 6, 7,
    ])
  })
})

describe('gifMaxDurationUs', () => {
  test('shrinks as the picture or the frame rate grows', () => {
    const small = gifMaxDurationUs(landscape, { width: 320, fps: 10 })
    expect(gifMaxDurationUs(landscape, { width: 640, fps: 10 })).toBeLessThan(
      small
    )
    expect(gifMaxDurationUs(landscape, { width: 320, fps: 20 })).toBeLessThan(
      small
    )
    expect(small).toBeGreaterThan(60_000_000)
  })
})

test('the estimate scales with duration and size', () => {
  const gif = { width: 480, fps: 15 }
  const base = estimateGifBytes(landscape, gif, 4_000_000)
  expect(estimateGifBytes(landscape, gif, 8_000_000)).toBeCloseTo(base * 2, -3)
  expect(
    estimateGifBytes(landscape, { ...gif, width: 640 }, 4_000_000)
  ).toBeGreaterThan(base)
})
