import { describe, expect, test } from 'bun:test'
import { cellWidth, gridColumns, isTablet } from './layout'

const PROJECTS = { columns: 2, minCell: 200, gap: 12 }
const TEMPLATES = { columns: 3, minCell: 150, gap: 12 }

describe('isTablet', () => {
  test('goes by the shortest side in either orientation', () => {
    expect(isTablet({ width: 412, height: 915 })).toBe(false)
    expect(isTablet({ width: 915, height: 412 })).toBe(false)
    expect(isTablet({ width: 800, height: 1280 })).toBe(true)
    expect(isTablet({ width: 1280, height: 800 })).toBe(true)
  })
})

describe('gridColumns', () => {
  test.each([320, 360, 390, 412, 440, 480])(
    'keeps the phone column count at %p dp',
    (width) => {
      expect(gridColumns(width, PROJECTS)).toBe(2)
      expect(gridColumns(width, TEMPLATES)).toBe(3)
    }
  )

  test('adds columns as the window gets wider', () => {
    expect(gridColumns(800, PROJECTS)).toBe(3)
    expect(gridColumns(1280, PROJECTS)).toBe(5)
    expect(gridColumns(1280, TEMPLATES)).toBe(7)
  })
})

describe('cellWidth', () => {
  test('splits the width between the side padding and the gaps', () => {
    expect(cellWidth(390, 2, 12)).toBe(173)
    expect(cellWidth(1280, 5, 12)).toBe(240)
  })
})
