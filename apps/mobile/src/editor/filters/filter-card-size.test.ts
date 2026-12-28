import { describe, expect, test } from 'bun:test'
import { fitFilterCards } from './filter-card-size'

describe('fitFilterCards', () => {
  test('fills four columns before the room is measured', () => {
    expect(fitFilterCards(400, 0)).toEqual({
      size: 90,
      columns: 4,
      height: 188,
      visible: 188,
    })
  })

  test('keeps the full size when two rows fit', () => {
    expect(fitFilterCards(400, 188)).toEqual({
      size: 90,
      columns: 4,
      height: 188,
      visible: 188,
    })
  })

  test('adds columns so one whole row fits a short sheet', () => {
    expect(fitFilterCards(400, 70)).toEqual({
      size: 57,
      columns: 6,
      height: 188,
      visible: 57,
    })
  })

  test('fits a row in the 70 dp a 640 dp tall phone leaves', () => {
    const fit = fitFilterCards(411, 70)
    expect(fit.size).toBeLessThanOrEqual(70)
    expect(fit.visible).toBeLessThanOrEqual(70)
  })

  test('shrinks the cards to the room when one more column would be too small', () => {
    expect(fitFilterCards(411, 54.9)).toEqual({
      size: 54,
      columns: 6,
      height: 192,
      visible: 54,
    })
  })

  test('shows only whole rows, so none is cut at the bottom', () => {
    expect(fitFilterCards(400, 150).visible).toBe(90)
  })

  test('never shrinks a card below a tappable size', () => {
    expect(fitFilterCards(400, 30).size).toBeGreaterThan(52)
  })
})
