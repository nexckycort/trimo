import { describe, expect, test } from 'bun:test'
import {
  cornerDragged,
  grabsCorner,
  offsetFromCenter,
  samePlacement,
} from './transform-geometry'

const frame = { width: 400, height: 225 }
const logo = { x: 0.5, y: 0.5, scale: 0.12, rotation: 0 }
const logoBase = { width: 400, height: 160 }
const large = { x: 0.5, y: 0.5, scale: 0.6, rotation: 0 }

describe('grabsCorner', () => {
  test('moves a small box when the touch starts on its center', () => {
    const offset = offsetFromCenter(203, 110, logo, frame)

    expect(grabsCorner(offset, logo, logoBase)).toBe(false)
  })

  test('resizes a small box from its corner handle', () => {
    expect(grabsCorner({ x: 30, y: 14 }, logo, logoBase)).toBe(true)
  })

  test('resizes a large box from its corner and moves it from inside', () => {
    expect(grabsCorner({ x: 115, y: 45 }, large, logoBase)).toBe(true)
    expect(grabsCorner({ x: 60, y: 20 }, large, logoBase)).toBe(false)
  })

  test('follows the corner of a rotated box', () => {
    const rotated = { ...large, rotation: 90 }

    expect(grabsCorner({ x: -48, y: 120 }, rotated, logoBase)).toBe(true)
    expect(grabsCorner({ x: 120, y: 48 }, rotated, logoBase)).toBe(false)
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
