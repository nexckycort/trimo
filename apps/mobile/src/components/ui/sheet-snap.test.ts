import { describe, expect, test } from 'bun:test'
import { DISMISS, sheetDragOffset, sheetSnapIndex } from './sheet-snap'

const SNAPS = [200, 400]

describe('sheetSnapIndex', () => {
  test('settles on the nearest snap point when released slowly', () => {
    expect(sheetSnapIndex(230, 0, SNAPS)).toBe(0)
    expect(sheetSnapIndex(330, 0, SNAPS)).toBe(1)
  })

  test('projects the release velocity before choosing', () => {
    expect(sheetSnapIndex(260, -800, SNAPS)).toBe(1)
    expect(sheetSnapIndex(360, 800, SNAPS)).toBe(0)
  })

  test('dismisses below half of the lowest snap point', () => {
    expect(sheetSnapIndex(90, 0, SNAPS)).toBe(DISMISS)
    expect(sheetSnapIndex(110, 0, SNAPS)).toBe(0)
  })

  test('dismisses a fast fling down from the lowest snap point', () => {
    expect(sheetSnapIndex(190, 1500, SNAPS)).toBe(DISMISS)
    expect(sheetSnapIndex(390, 1500, SNAPS)).toBe(0)
  })

  test('a single snap point stays open or dismisses', () => {
    expect(sheetSnapIndex(150, 0, [180])).toBe(0)
    expect(sheetSnapIndex(60, 0, [180])).toBe(DISMISS)
  })
})

describe('sheetDragOffset', () => {
  test('follows the finger down and up to the tallest snap point', () => {
    expect(sheetDragOffset(50, 200, 400)).toBe(50)
    expect(sheetDragOffset(-200, 200, 400)).toBe(-200)
  })

  test('resists dragging past the tallest snap point', () => {
    expect(sheetDragOffset(-216, 200, 400)).toBe(-204)
    expect(sheetDragOffset(-100, 400, 400)).toBe(-10)
  })
})
