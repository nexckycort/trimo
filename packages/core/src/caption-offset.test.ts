import { expect, test } from 'bun:test'
import { formatOffsetMs, shiftPreview } from './caption-offset.ts'

const range = { minUs: -1_000_000, maxUs: 500_000 }

test('an empty or unreadable offset applies nothing', () => {
  ;['', '  ', '-', 'abc', '1.2.3'].forEach((text) =>
    expect(shiftPreview(range, text)).toEqual({ offsetUs: null, appliedUs: 0 })
  )
})

test('milliseconds become microseconds and accept a decimal comma', () => {
  expect(shiftPreview(range, '-250')).toEqual({
    offsetUs: -250_000,
    appliedUs: -250_000,
  })
  expect(shiftPreview(range, ' 1,5 ')).toEqual({
    offsetUs: 1_500,
    appliedUs: 1_500,
  })
})

test('an offset past either edge is limited to the range', () => {
  expect(shiftPreview(range, '-5000')).toEqual({
    offsetUs: -5_000_000,
    appliedUs: -1_000_000,
  })
  expect(shiftPreview(range, '900')).toEqual({
    offsetUs: 900_000,
    appliedUs: 500_000,
  })
})

test('a range with no room leaves nothing to apply', () => {
  expect(shiftPreview({ minUs: 0, maxUs: 0 }, '500')).toEqual({
    offsetUs: 500_000,
    appliedUs: 0,
  })
  expect(shiftPreview({ minUs: 0, maxUs: 0 }, '-250').appliedUs).toBe(0)
})

test('the offset sign is written out without Intl', () => {
  expect(formatOffsetMs(500_000)).toBe('+500')
  expect(formatOffsetMs(-250_000)).toBe('-250')
  expect(formatOffsetMs(0)).toBe('0')
  expect(formatOffsetMs(-0)).toBe('0')
  expect(formatOffsetMs(1_500)).toBe('+1.5')
})
