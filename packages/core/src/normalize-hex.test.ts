import { expect, test } from 'bun:test'
import { normalizeHex } from './normalize-hex.ts'

test('hex input is normalized to lowercase #rrggbb', () => {
  expect(normalizeHex('#FF8800')).toBe('#ff8800')
  expect(normalizeHex(' ff8800 ')).toBe('#ff8800')
  expect(normalizeHex('#f80')).toBe('#ff8800')
  expect(normalizeHex('f80')).toBe('#ff8800')
})

test('anything that is not a 3 or 6 digit hex is rejected', () => {
  expect(normalizeHex('')).toBeNull()
  expect(normalizeHex('#ff88')).toBeNull()
  expect(normalizeHex('#gg8800')).toBeNull()
  expect(normalizeHex('red')).toBeNull()
})
