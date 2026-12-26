import { describe, expect, test } from 'bun:test'
import {
  frameBar,
  type HeldFrame,
  reframed,
  reframeGuides,
  shownCrop,
} from './slot-framing'

const held: HeldFrame = {
  clipId: 'clip',
  startUs: 0,
  crop: { left: 0.25, right: 0.25, top: 0, bottom: 0 },
  flipX: false,
  flipY: false,
  width: 200,
  height: 400,
}

describe('reframed', () => {
  test('keeps the picture under the finger', () => {
    expect(reframed(held, 40, 0).left).toBeCloseTo(0.15)
    expect(reframed(held, -40, 0).left).toBeCloseTo(0.35)
  })

  test('moves a flipped picture with the finger too', () => {
    expect(reframed({ ...held, flipX: true }, 40, 0).left).toBeCloseTo(0.35)
  })

  test('stops at the edges and keeps the size', () => {
    expect(reframed(held, 900, 0)).toEqual({
      ...held.crop,
      left: 0,
      right: 0.5,
    })
    expect(reframed(held, -900, 0)).toEqual({
      ...held.crop,
      left: 0.5,
      right: 0,
    })
  })

  test('rests on the center when it is close', () => {
    const start = { ...held, crop: { ...held.crop, left: 0.1, right: 0.4 } }
    expect(reframed(start, -58, 0).left).toBe(0.25)
  })

  test('does not move where there is nothing to spare', () => {
    expect(reframed(held, 0, 120)).toEqual(held.crop)
  })
})

describe('reframeGuides', () => {
  test('marks the center and the edges only where the picture moves', () => {
    expect(reframeGuides(held.crop)).toMatchObject({
      centerX: true,
      centerY: false,
      left: false,
      top: false,
    })
    expect(reframeGuides(reframed(held, 900, 0))).toMatchObject({
      centerX: false,
      left: true,
      right: false,
    })
  })

  test('marks the side seen on screen when the picture is flipped', () => {
    const crop = reframed(held, 900, 0)
    expect(reframeGuides(shownCrop(crop, true, false))).toMatchObject({
      left: false,
      right: true,
    })
  })
})

test('frameBar shows which part of the picture is seen', () => {
  expect(frameBar(0.25, 0.25, 100)).toEqual({
    visible: true,
    offset: 25,
    size: 50,
  })
  expect(frameBar(0, 0, 100).visible).toBe(false)
})
