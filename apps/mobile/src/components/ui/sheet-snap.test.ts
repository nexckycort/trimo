import { describe, expect, test } from 'bun:test'
import {
  DISMISS,
  restingSnapPoints,
  sheetDragOffset,
  sheetSnapIndex,
} from './sheet-snap'

const SNAPS = [200, 400]

describe('restingSnapPoints', () => {
  test('keeps the points of a sheet that already rests low enough', () => {
    expect(restingSnapPoints([240, 440], 257)).toEqual([240, 440])
  })

  test('rests a taller sheet lower and still lets it rise', () => {
    expect(restingSnapPoints([480], 257)).toEqual([257, 480])
    expect(restingSnapPoints([300, 520], 257)).toEqual([257, 300, 520])
  })

  test('drops a point too close to the resting one', () => {
    expect(restingSnapPoints([270, 430], 257)).toEqual([257, 430])
  })
})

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
