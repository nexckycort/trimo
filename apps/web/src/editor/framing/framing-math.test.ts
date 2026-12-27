import { describe, expect, test } from 'bun:test'
import { NO_CROP } from '@trimo/core'
import {
  cropAspect,
  cropGrabAt,
  dragCrop,
  lockCrop,
  setCropEdge,
} from './framing-math'

const landscape = { width: 1920, height: 1080 }

const spans = (crop: {
  left: number
  top: number
  right: number
  bottom: number
}) => ({
  width: 1 - crop.left - crop.right,
  height: 1 - crop.top - crop.bottom,
})

describe('cropAspect', () => {
  test('converts a pixel ratio to source fractions', () => {
    expect(cropAspect('free', landscape)).toBeNull()
    expect(cropAspect('16:9', landscape)).toBeCloseTo(1, 9)
    expect(cropAspect('1:1', landscape)).toBeCloseTo(1080 / 1920, 9)
  })
})

describe('cropGrabAt', () => {
  const crop = { left: 0.2, top: 0.2, right: 0.2, bottom: 0.2 }

  test('finds corners first, then edges, else moves', () => {
    expect(cropGrabAt(0.21, 0.19, crop, 0.05)).toBe('topLeft')
    expect(cropGrabAt(0.8, 0.8, crop, 0.05)).toBe('bottomRight')
    expect(cropGrabAt(0.2, 0.5, crop, 0.05)).toBe('left')
    expect(cropGrabAt(0.5, 0.82, crop, 0.05)).toBe('bottom')
    expect(cropGrabAt(0.5, 0.5, crop, 0.05)).toBe('move')
  })
})

describe('dragCrop', () => {
  test('a free edge follows the finger', () => {
    expect(dragCrop(NO_CROP, 'left', 0.25, 0.3, null)).toEqual({
      ...NO_CROP,
      left: 0.25,
    })
  })

  test('an edge stops at the minimum span and at the frame', () => {
    expect(dragCrop(NO_CROP, 'right', -2, 0, null).right).toBeCloseTo(0.9, 9)
    expect(dragCrop(NO_CROP, 'top', 0, -1, null).top).toBe(0)
  })

  test('moving keeps the size and stays inside the frame', () => {
    const crop = { left: 0.2, top: 0.2, right: 0.4, bottom: 0.4 }
    const moved = dragCrop(crop, 'move', 0.5, -0.5, null)

    expect(moved.left).toBeCloseTo(0.6, 9)
    expect(moved.right).toBeCloseTo(0, 9)
    expect(moved.top).toBeCloseTo(0, 9)
    expect(moved.bottom).toBeCloseTo(0.6, 9)
  })

  test('a locked corner keeps the aspect and the opposite corner', () => {
    const crop = dragCrop(NO_CROP, 'topLeft', 0.5, 0.1, 1)

    expect(spans(crop).width).toBeCloseTo(spans(crop).height, 9)
    expect(crop.right).toBe(0)
    expect(crop.bottom).toBe(0)
  })

  test('a locked edge grows the other side around its center, inside the frame', () => {
    const start = { left: 0.3, top: 0.3, right: 0.3, bottom: 0.3 }
    const crop = dragCrop(start, 'right', 0.5, 0, 0.5)

    expect(spans(crop).width / spans(crop).height).toBeCloseTo(0.5, 9)
    expect(crop.left).toBeCloseTo(0.3, 9)
    expect(crop.top).toBeGreaterThanOrEqual(0)
    expect(crop.bottom).toBeGreaterThanOrEqual(0)
  })
})

describe('lockCrop', () => {
  test('fits the largest centered region of the aspect', () => {
    const crop = lockCrop(NO_CROP, 0.5)

    expect(crop.top).toBe(0)
    expect(crop.bottom).toBe(0)
    expect(crop.left).toBeCloseTo(0.25, 9)
    expect(crop.right).toBeCloseTo(0.25, 9)
  })

  test('free keeps the crop', () => {
    expect(lockCrop(NO_CROP, null)).toBe(NO_CROP)
  })
})

describe('setCropEdge', () => {
  test('each edge takes the value it is set to', () => {
    expect(setCropEdge(NO_CROP, 'left', 0.2, null).left).toBeCloseTo(0.2, 9)
    expect(setCropEdge(NO_CROP, 'right', 0.3, null).right).toBeCloseTo(0.3, 9)
    expect(setCropEdge(NO_CROP, 'top', 0.1, null).top).toBeCloseTo(0.1, 9)
    expect(setCropEdge(NO_CROP, 'bottom', 0.4, null).bottom).toBeCloseTo(0.4, 9)
  })

  test('setting an edge back down uncrops it and leaves the others alone', () => {
    const crop = { left: 0.2, top: 0.1, right: 0.3, bottom: 0.4 }

    expect(setCropEdge(crop, 'right', 0, null)).toEqual({ ...crop, right: 0 })
  })

  test('an edge stops at the minimum span against the opposite edge', () => {
    const crop = { ...NO_CROP, left: 0.5 }

    expect(setCropEdge(crop, 'right', 0.9, null).right).toBeCloseTo(
      0.5 - 0.1,
      9
    )
  })

  test('a locked ratio moves the other edges with it', () => {
    const aspect = cropAspect('1:1', landscape)
    const locked = setCropEdge(NO_CROP, 'left', 0.2, aspect)
    const size = spans(locked)

    expect(
      (size.width * landscape.width) / (size.height * landscape.height)
    ).toBeCloseTo(1, 6)
  })
})

test('a locked square stops when its narrower source span reaches the minimum', () => {
  const aspect = cropAspect('1:1', landscape)!
  const start = lockCrop(NO_CROP, aspect)
  const crop = spans(dragCrop(start, 'bottom', 0, -1, aspect))
  expect(crop.width).toBeCloseTo(0.1)
  expect(crop.width / crop.height).toBeCloseTo(aspect)
  const tiny = lockCrop({ ...NO_CROP, left: 0.9, top: 0.9 }, 2)
  expect(tiny.left).toBeCloseTo(0.8)
  expect(tiny.right).toBeCloseTo(0)
  expect(spans(tiny).height).toBeCloseTo(0.1)
})
