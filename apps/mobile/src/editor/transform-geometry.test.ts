import { describe, expect, test } from 'bun:test'
import {
  cornerBox,
  cornerDragged,
  cornerNudge,
  formatDegrees,
  grabsCorner,
  offsetFromCenter,
  reachableCorner,
  samePlacement,
  squaredAngle,
} from './transform-geometry'

const frame = { width: 400, height: 225 }
const logo = { x: 0.5, y: 0.5, scale: 0.12, rotation: 0 }
const logoBase = { width: 400, height: 160 }
const large = { x: 0.5, y: 0.5, scale: 0.6, rotation: 0 }
const roomy = { frame, inset: { x: 1000, y: 1000 } }
const tight = { frame, inset: { x: 0, y: 40 } }

describe('grabsCorner', () => {
  test('moves a small box when the touch starts on its center', () => {
    const offset = offsetFromCenter(203, 110, logo, frame)

    expect(grabsCorner(offset, cornerBox(logo, logoBase, frame), roomy)).toBe(
      false
    )
  })

  test('resizes a small box from its corner handle', () => {
    expect(
      grabsCorner({ x: 30, y: 14 }, cornerBox(logo, logoBase, frame), roomy)
    ).toBe(true)
  })

  test('resizes a large box from its corner and moves it from inside', () => {
    expect(
      grabsCorner({ x: 115, y: 45 }, cornerBox(large, logoBase, frame), roomy)
    ).toBe(true)
    expect(
      grabsCorner({ x: 60, y: 20 }, cornerBox(large, logoBase, frame), roomy)
    ).toBe(false)
  })

  test('follows the corner of a rotated box', () => {
    const rotated = { ...large, rotation: 90 }

    expect(
      grabsCorner(
        { x: -48, y: 120 },
        cornerBox(rotated, logoBase, frame),
        roomy
      )
    ).toBe(true)
    expect(
      grabsCorner({ x: 120, y: 48 }, cornerBox(rotated, logoBase, frame), roomy)
    ).toBe(false)
  })
})

describe('reachableCorner', () => {
  const huge = { x: 0.5, y: 0.5, scale: 3, rotation: 0 }

  test('leaves a corner that is inside the stage where it is', () => {
    expect(
      reachableCorner(cornerBox(large, logoBase, frame), 1, 1, tight)
    ).toEqual({ x: 120, y: 48 })
  })

  test('pulls a corner that falls outside back to the edge of the stage', () => {
    const corner = reachableCorner(
      cornerBox(huge, logoBase, frame),
      1,
      1,
      tight
    )

    expect(corner).toEqual({ x: 200 - 13, y: 112.5 + 40 - 13 })
  })

  test('the resize touch is taken where the handle was pulled to', () => {
    const box = cornerBox(huge, logoBase, frame)

    expect(grabsCorner({ x: 185, y: 138 }, box, tight)).toBe(true)
    expect(grabsCorner({ x: 600, y: 240 }, box, tight)).toBe(false)
  })

  test('the handle moves by the same distance inside a scaled, turned box', () => {
    const turnedBox = cornerBox({ ...huge, rotation: 90 }, logoBase, frame)
    const nudge = cornerNudge(turnedBox, 1, 1, tight, 2)
    const reach = reachableCorner(turnedBox, 1, 1, tight)

    expect(nudge.x * 2).toBeCloseTo(reach.y - 600)
    expect(nudge.y * 2).toBeCloseTo(-(reach.x + 240))
  })
})

describe('cornerDragged', () => {
  test('scales with the distance from the center', () => {
    const dragged = cornerDragged(large, { x: 120, y: 0 }, 120, 0, 0.05, 4)

    expect(dragged.scale).toBeCloseTo(1.2, 9)
    expect(dragged.rotation).toBeCloseTo(0, 9)
  })

  test('rotates with the angle around the center', () => {
    const dragged = cornerDragged(large, { x: 100, y: 0 }, -100, 100, 0.05, 4)

    expect(dragged.scale).toBeCloseTo(0.6, 9)
    expect(dragged.rotation).toBeCloseTo(90, 9)
  })

  test('keeps the scale inside its limits', () => {
    expect(cornerDragged(logo, { x: 30, y: 14 }, 900, 900, 0.05, 4).scale).toBe(
      4
    )
    expect(cornerDragged(logo, { x: 30, y: 14 }, -30, -14, 0.05, 4).scale).toBe(
      0.05
    )
  })
})

describe('samePlacement', () => {
  test('compares by value', () => {
    expect(samePlacement(logo, { ...logo })).toBe(true)
    expect(samePlacement(logo, { ...logo, scale: 0.2 })).toBe(false)
  })
})

describe('squaredAngle', () => {
  test('snaps near a right angle and keeps it between -180 and 180', () => {
    expect(squaredAngle(2)).toBe(0)
    expect(squaredAngle(-88)).toBe(-90)
    expect(squaredAngle(268)).toBe(-90)
    expect(squaredAngle(-182)).toBe(180)
    expect(squaredAngle(362)).toBe(0)
  })

  test('leaves an angle far from a right angle alone', () => {
    expect(squaredAngle(45)).toBeNull()
  })
})

describe('formatDegrees', () => {
  test('shows the angle between -180 and 180', () => {
    expect(formatDegrees(200)).toBe('-160°')
    expect(formatDegrees(270)).toBe('-90°')
    expect(formatDegrees(-180)).toBe('180°')
    expect(formatDegrees(-0.3)).toBe('0°')
    expect(formatDegrees(45.4)).toBe('45°')
  })
})
