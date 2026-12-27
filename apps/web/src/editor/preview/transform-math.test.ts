import { describe, expect, test } from 'bun:test'
import {
  containedFrame,
  contains,
  cornerDragged,
  cornerOf,
  grabsCorner,
  moved,
  outsideSafeArea,
  placedBox,
  squaredAngle,
} from './transform-math'

const frame = { width: 400, height: 800 }
const logo = { x: 0.5, y: 0.25, scale: 0.5, rotation: 0 }
const base = { width: 400, height: 200 }
const limits = { minScale: 0.05, maxScale: 4 }

describe('transform box', () => {
  test('places the box in frame pixels', () => {
    expect(placedBox(logo, base, frame)).toEqual({
      center: { x: 200, y: 200 },
      size: { width: 200, height: 100 },
      rotation: 0,
    })
  })

  test('the corner handle follows the rotation', () => {
    const box = placedBox({ ...logo, rotation: 90 }, base, frame)
    const corner = cornerOf(box)
    expect(corner.x).toBeCloseTo(150, 6)
    expect(corner.y).toBeCloseTo(300, 6)
    expect(grabsCorner({ x: 155, y: 296 }, box)).toBe(true)
    expect(grabsCorner({ x: 300, y: 250 }, box)).toBe(false)
  })

  test('hits inside the rotated box only', () => {
    const box = placedBox({ ...logo, rotation: 90 }, base, frame)
    expect(contains({ x: 200, y: 290 }, box)).toBe(true)
    expect(contains({ x: 290, y: 200 }, box)).toBe(false)
  })
})

describe('moving', () => {
  test('follows the pointer and stays inside the frame', () => {
    expect(moved(logo, { x: 40, y: -400 }, frame).placement).toEqual({
      ...logo,
      x: 0.6,
      y: 0,
    })
  })

  test('snaps to the center lines and shows their guides', () => {
    const near = moved(logo, { x: 5, y: 195 }, frame)
    expect(near.placement.x).toBe(0.5)
    expect(near.placement.y).toBe(0.5)
    expect(near.guides).toEqual({ centerX: true, centerY: true })
    expect(moved(logo, { x: 20, y: 0 }, frame).guides.centerX).toBe(false)
  })
})

describe('corner drag', () => {
  test('scales by the distance from the center', () => {
    const next = cornerDragged(
      logo,
      { x: 100, y: 50 },
      { x: 100, y: 50 },
      limits
    )
    expect(next.scale).toBeCloseTo(1, 6)
    expect(next.rotation).toBe(0)
  })

  test('rotates around the center and snaps to right angles', () => {
    const turned = cornerDragged(
      logo,
      { x: 100, y: 0 },
      { x: -100, y: 100 },
      limits
    )
    expect(turned.rotation).toBe(90)
    const free = cornerDragged(
      logo,
      { x: 100, y: 0 },
      { x: -50, y: 100 },
      limits
    )
    expect(free.rotation).toBeCloseTo(63.43, 1)
  })

  test('keeps the scale inside its limits', () => {
    expect(
      cornerDragged(logo, { x: 100, y: 0 }, { x: -99, y: 0 }, limits).scale
    ).toBe(0.05)
  })

  test('snaps only near a right angle', () => {
    expect(squaredAngle(-178)).toBe(180)
    expect(squaredAngle(3)).toBe(0)
    expect(squaredAngle(10)).toBeNull()
  })
})

describe('containedFrame', () => {
  test('letterboxes the canvas inside the preview', () => {
    expect(
      containedFrame({ width: 1080, height: 1920 }, { width: 800, height: 400 })
    ).toEqual({ x: 287.5, y: 0, width: 225, height: 400 })
  })
})

const textBox = (x: number, y: number) => ({
  center: { x, y },
  size: { width: 200, height: 100 },
  rotation: 0,
})

describe('outsideSafeArea', () => {
  const square = { width: 1000, height: 1000 }

  test('is false while the box stays inside the margins', () => {
    expect(outsideSafeArea(textBox(500, 500), square)).toBe(false)
    expect(outsideSafeArea(textBox(180, 130), square)).toBe(false)
  })

  test('is true when the box crosses any margin, with a taller bottom one', () => {
    expect(outsideSafeArea(textBox(179, 500), square)).toBe(true)
    expect(outsideSafeArea(textBox(821, 500), square)).toBe(true)
    expect(outsideSafeArea(textBox(500, 129), square)).toBe(true)
    expect(outsideSafeArea(textBox(500, 790), square)).toBe(false)
    expect(outsideSafeArea(textBox(500, 791), square)).toBe(true)
  })
})

test('rotation can move the top edge across the safe margin', () => {
  const canvas = { width: 1000, height: 1000 }
  expect(outsideSafeArea({ ...textBox(500, 130), rotation: 90 }, canvas)).toBe(
    true
  )
  expect(outsideSafeArea({ ...textBox(150, 500), rotation: -90 }, canvas)).toBe(
    false
  )
})
