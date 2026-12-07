import { describe, expect, test } from 'bun:test'
import { fitFilterCards } from './filter-card-size'

describe('fitFilterCards', () => {
  test('fills four columns before the room is measured', () => {
    expect(fitFilterCards(400, 0)).toEqual({
      size: 90,
      columns: 4,
      height: 188,
    })
  })

  test('keeps the full size when two rows fit', () => {
    expect(fitFilterCards(400, 188).size).toBe(90)
  })

  test('adds columns so one whole row fits a short sheet', () => {
    expect(fitFilterCards(400, 70)).toEqual({
      size: 70,
      columns: 5,
      height: 188,
    })
  })

  test('never shrinks a card below a readable size', () => {
    expect(fitFilterCards(400, 30).size).toBe(70)
  })
})
