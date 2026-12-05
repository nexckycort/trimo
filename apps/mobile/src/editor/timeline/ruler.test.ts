import { expect, test } from 'bun:test'
import { rulerHasDots, rulerLabel, rulerStepUs } from './ruler'

test('the ruler labels frames when a few frames fill the screen', () => {
  expect(rulerStepUs(1800, 30)).toBe(166_667)
  expect(rulerLabel(1, 166_667, 30)).toBe('5f')
  expect(rulerLabel(5, 166_667, 30)).toBe('25f')
  expect(rulerLabel(6, 166_667, 30)).toBe('00:01')
})

test('the ruler labels half seconds, then whole seconds', () => {
  expect(rulerStepUs(200, 30)).toBe(500_000)
  expect(rulerLabel(3, 500_000, 30)).toBe('15f')
  expect(rulerLabel(4, 500_000, 30)).toBe('00:02')
  expect(rulerStepUs(80, 30)).toBe(1_000_000)
})

test('the ruler widens its step as the timeline zooms out', () => {
  expect(rulerStepUs(60, 30)).toBe(2_000_000)
  expect(rulerStepUs(20, 30)).toBe(5_000_000)
  expect(rulerStepUs(8, 30)).toBe(10_000_000)
  expect(rulerStepUs(4, 30)).toBe(20_000_000)
  expect(rulerStepUs(0.03, 30)).toBe(3_600_000_000)
})

test('labels past a minute keep counting minutes', () => {
  expect(rulerLabel(8, 10_000_000, 30)).toBe('01:20')
  expect(rulerLabel(2, 3_600_000_000, 30)).toBe('120:00')
})

test('a dot sits between two labels only when there is room for it', () => {
  expect(rulerHasDots(2_000_000, 60)).toBe(true)
  expect(rulerHasDots(1_000_000, 50)).toBe(false)
})
