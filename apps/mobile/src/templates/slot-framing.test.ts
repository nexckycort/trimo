import { describe, expect, test } from 'bun:test'
import {
  centeredCrop,
  maxZoomOf,
  pannedCrop,
  widestSpans,
  zoomedCrop,
  zoomOf,
} from './slot-framing'

const crop = { left: 0.25, right: 0.25, top: 0, bottom: 0 }
const widest = { x: 0.5, y: 1 }
const CENTER = { x: 0.5, y: 0.5 }

describe('slot framing', () => {
  test('finds the widest frame with the shape of the current one', () => {
    expect(widestSpans(crop)).toEqual(widest)
    const closer = zoomedCrop(crop, widest, 2, CENTER)
    expect(widestSpans(closer).x).toBeCloseTo(0.5)
    expect(widestSpans(closer).y).toBeCloseTo(1)
    expect(centeredCrop(widest)).toEqual(crop)
  })

  test('keeps the picture under the finger and stops at its edges', () => {
    expect(pannedCrop(crop, 0.2, 0).left).toBeCloseTo(0.15)
    expect(pannedCrop(crop, 9, 0)).toEqual({ ...crop, left: 0, right: 0.5 })
    expect(pannedCrop(crop, 0, 0.4)).toEqual(crop)
  })

  test('zooms around the point between the fingers', () => {
    const closer = zoomedCrop(crop, widest, 2, { x: 0, y: 1 })
    expect(zoomOf(closer, widest)).toBeCloseTo(2)
    expect(closer.left).toBeCloseTo(0.25)
    expect(closer.bottom).toBeCloseTo(0)
  })

  test('never leaves the picture when it zooms out at an edge', () => {
    const corner = pannedCrop(zoomedCrop(crop, widest, 3, CENTER), -9, -9)
    const out = zoomedCrop(corner, widest, 1, CENTER)
    expect(out.right).toBeCloseTo(0)
    expect(out.left).toBeCloseTo(0.5)
    expect(out.top).toBeCloseTo(0)
  })

  test('zooms less when the frame is already a thin part', () => {
    expect(maxZoomOf(widest)).toBe(3)
    expect(maxZoomOf({ x: 1, y: 0.22 })).toBeCloseTo(2)
    expect(maxZoomOf({ x: 1, y: 0.05 })).toBe(1)
  })
})
