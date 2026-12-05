import { describe, expect, test } from 'bun:test'
import {
  clampStartUs,
  edgeScrollPx,
  fitView,
  followPlayhead,
  usToX,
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
