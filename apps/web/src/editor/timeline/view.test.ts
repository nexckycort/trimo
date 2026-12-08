import { describe, expect, test } from 'bun:test'
import {
  clampStartUs,
  edgeScrollPx,
  fitView,
  followPlayhead,
  scrollRange,
  scrollThumb,
  thumbStartUs,
  usToX,
  wheelScrollPx,
  wheelZoomFactor,
  xToUs,
  zoomAt,
  zoomLimits,
} from './view'

const view = { startUs: 10_000_000, pxPerSecond: 100, width: 1000 }
const limits = zoomLimits(1000, 120_000_000, 30)

describe('zoomAt', () => {
  test('the time under the pointer stays under the pointer', () => {
    const anchorUs = xToUs(300, view)
    const zoomed = zoomAt(view, 250, 300, limits, 120_000_000)
    expect(zoomed.pxPerSecond).toBe(250)
    expect(xToUs(300, zoomed)).toBeCloseTo(anchorUs)
  })

  test('zoom stops at single frames and at the whole project', () => {
    expect(zoomAt(view, 1e9, 300, limits, 120_000_000).pxPerSecond).toBe(
      96 * 30
    )
    expect(zoomAt(view, 0.0001, 300, limits, 120_000_000).pxPerSecond).toBe(
      limits.minPxPerSecond
    )
  })

  test('a pinch out and back in returns to the same view', () => {
    const out = zoomAt(
      view,
      view.pxPerSecond * wheelZoomFactor(30),
      420,
      limits,
      120_000_000
    )
    const back = zoomAt(
      out,
      out.pxPerSecond * wheelZoomFactor(-30),
      420,
      limits,
      120_000_000
    )
    expect(back.pxPerSecond).toBeCloseTo(view.pxPerSecond)
    expect(back.startUs).toBeCloseTo(view.startUs)
  })
})

describe('scrolling', () => {
  test('stops a few pixels before the start', () => {
    expect(clampStartUs(-50_000_000, view, 120_000_000)).toBe(-120_000)
  })

  test('stops when the end of the project reaches the middle', () => {
    expect(clampStartUs(500_000_000, view, 120_000_000)).toBe(115_000_000)
  })

  test('fitting shows the whole project from the start', () => {
    const fitted = fitView(1000, 120_000_000, 30)
    expect(usToX(0, fitted)).toBeGreaterThan(0)
    expect(usToX(120_000_000, fitted)).toBeLessThan(1000)
  })

  test('playback that runs off the right edge pages the view along', () => {
    expect(followPlayhead(view, 15_000_000, 120_000_000)).toBe(view.startUs)
    const paged = followPlayhead(view, 25_000_000, 120_000_000)
    expect(usToX(25_000_000, { ...view, startUs: paged })).toBeCloseTo(100)
  })

  test('dragging near an edge scrolls toward it, faster the closer it gets', () => {
    expect(edgeScrollPx(500, 1000, 16)).toBe(0)
    expect(edgeScrollPx(990, 1000, 16)).toBeGreaterThan(
      edgeScrollPx(970, 1000, 16)
    )
    expect(edgeScrollPx(4, 1000, 16)).toBeLessThan(0)
  })
})

describe('scrollThumb', () => {
  const contentUs = 120_000_000

  test('the thumb spans the visible share of the scrollable content', () => {
    const thumb = scrollThumb(view, contentUs)
    const range = scrollRange(view, contentUs)
    const totalUs = range.maxUs - range.minUs + 10_000_000
    expect(thumb.size).toBeCloseTo(10_000_000 / totalUs)
    expect(thumb.start).toBeCloseTo((view.startUs - range.minUs) / totalUs)
  })

  test('the thumb sits at both ends when the view does', () => {
    const range = scrollRange(view, contentUs)
    const last = scrollThumb({ ...view, startUs: range.maxUs }, contentUs)
    expect(
      scrollThumb({ ...view, startUs: range.minUs }, contentUs).start
    ).toBe(0)
    expect(last.start + last.size).toBeCloseTo(1)
  })

  test('a project that fits the view fills the track', () => {
    expect(scrollThumb(fitView(1000, 1_000_000, 30), 0).size).toBe(1)
  })

  test('moving the thumb back to where it was restores the view', () => {
    expect(
      thumbStartUs(scrollThumb(view, contentUs).start, view, contentUs)
    ).toBeCloseTo(view.startUs)
  })

  test('the thumb cannot drag the view past the content', () => {
    const range = scrollRange(view, contentUs)
    expect(thumbStartUs(-1, view, contentUs)).toBe(range.minUs)
    expect(thumbStartUs(2, view, contentUs)).toBe(range.maxUs)
  })
})

describe('wheelScrollPx', () => {
  const wheel = { dx: 0, dy: 0, zoom: false, horizontal: false }

  test('a plain wheel scrolls the lanes when they overflow', () => {
    expect(wheelScrollPx({ ...wheel, dy: 40 }, true)).toEqual({ x: 0, y: 40 })
  })

  test('a plain wheel scrolls time when the lanes fit', () => {
    expect(wheelScrollPx({ ...wheel, dy: 40 }, false)).toEqual({ x: 40, y: 0 })
  })

  test('shift+wheel and trackpad swipes scroll time', () => {
    expect(wheelScrollPx({ ...wheel, dy: 40, horizontal: true }, true)).toEqual(
      { x: 40, y: 0 }
    )
    expect(wheelScrollPx({ ...wheel, dx: 40, horizontal: true }, true)).toEqual(
      { x: 40, y: 0 }
    )
    expect(wheelScrollPx({ ...wheel, dx: 25, dy: 3 }, true)).toEqual({
      x: 25,
      y: 3,
    })
  })

  test('zooming never scrolls', () => {
    expect(wheelScrollPx({ ...wheel, dy: 40, zoom: true }, true)).toEqual({
      x: 0,
      y: 0,
    })
  })
})
