import { expect, test } from 'bun:test'
import { parseSizeLimit } from './size-limit'

test('custom video size accepts decimal limits and rejects empty or out-of-range edits', () => {
  expect(parseSizeLimit('25')).toBe(25)
  expect(parseSizeLimit('')).toBeNull()
  expect(parseSizeLimit('0.24')).toBeNull()
  expect(parseSizeLimit('0.25')).toBe(0.25)
  expect(parseSizeLimit('4096')).toBe(4096)
  expect(parseSizeLimit('4097')).toBeNull()
  expect(parseSizeLimit('invalid')).toBeNull()
})
