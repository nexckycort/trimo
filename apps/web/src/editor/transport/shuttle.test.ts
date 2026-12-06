import { expect, test } from 'bun:test'
import { nextShuttleRate } from './shuttle'

test('L plays, and each further L doubles the speed up to 8x', () => {
  expect(nextShuttleRate(0, 'l')).toBe(1)
  expect(nextShuttleRate(1, 'l')).toBe(2)
  expect(nextShuttleRate(4, 'l')).toBe(8)
  expect(nextShuttleRate(8, 'l')).toBe(8)
})

test('J runs backwards the same way, and the opposite key turns around at 1x', () => {
  expect(nextShuttleRate(0, 'j')).toBe(-1)
  expect(nextShuttleRate(-2, 'j')).toBe(-4)
  expect(nextShuttleRate(4, 'j')).toBe(-1)
  expect(nextShuttleRate(-8, 'l')).toBe(1)
})

test('K stops', () => {
  expect(nextShuttleRate(-4, 'k')).toBe(0)
})
