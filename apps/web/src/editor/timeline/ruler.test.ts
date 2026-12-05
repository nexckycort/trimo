import { describe, expect, test } from 'bun:test'
import { MIN_LABEL_PX, rulerLabel, rulerTicks } from './ruler'

describe('rulerTicks', () => {
  test('zoomed all the way in, every frame gets a label', () => {
    expect(rulerTicks(96 * 30, 30)).toEqual({
      stepUs: 1_000_000 / 30,
      minorCount: 1,
    })
  })

  test('between frames and seconds, labels land on whole frames', () => {
    const ticks = rulerTicks(600, 30)
    expect(ticks.stepUs).toBeCloseTo((5 * 1_000_000) / 30)
    expect(ticks.minorCount).toBe(5)
  })

  test('at the default zoom, labels are seconds apart', () => {
    expect(rulerTicks(60, 30)).toEqual({ stepUs: 2_000_000, minorCount: 2 })
  })

  test('a long project fitted to the screen gets minute labels', () => {
    const ticks = rulerTicks(900 / 3600, 30)
    expect(ticks.stepUs).toBe(600_000_000)
    expect((ticks.stepUs / 1_000_000) * (900 / 3600)).toBeGreaterThanOrEqual(
      MIN_LABEL_PX
    )
  })

  test('labels never get closer than the minimum spacing', () => {
    ;[0.01, 0.3, 7, 45, 333, 2000].forEach((pxPerSecond) => {
      const ticks = rulerTicks(pxPerSecond, 25)
      expect((ticks.stepUs / 1_000_000) * pxPerSecond).toBeGreaterThanOrEqual(
        MIN_LABEL_PX
      )
    })
  })
})

describe('rulerLabel', () => {
  test('whole seconds read as minutes and seconds', () => {
    expect(rulerLabel(0, 30)).toBe('0:00')
    expect(rulerLabel(75_000_000, 30)).toBe('1:15')
  })

  test('past an hour, the hours come first', () => {
    expect(rulerLabel(3_725_000_000, 30)).toBe('1:02:05')
  })

  test('ticks between seconds read as frames', () => {
    expect(rulerLabel((5 * 1_000_000) / 30, 30)).toBe('5f')
    expect(rulerLabel(1_000_000 + (10 * 1_000_000) / 30, 30)).toBe('10f')
  })

  test('a tick a hair short of a second still reads as that second', () => {
    expect(rulerLabel(30 * (1_000_000 / 30), 30)).toBe('0:01')
  })
})
