import { expect, test } from 'bun:test'
import { parseMegabytes, sizeChoice } from './size-choice'

test('no limit is the none choice until custom is opened', () => {
  expect(sizeChoice(null, false)).toBe('none')
  expect(sizeChoice(null, true)).toBe('custom')
})

test('the preset sizes are recognised', () => {
  expect(sizeChoice(10_000_000, false)).toBe('10')
  expect(sizeChoice(25_000_000, false)).toBe('25')
  expect(sizeChoice(50_000_000, false)).toBe('50')
})

test('a preset size typed as a custom limit stays custom', () => {
  expect(sizeChoice(25_000_000, true)).toBe('custom')
})

test('any other size is custom', () => {
  expect(sizeChoice(7_500_000, false)).toBe('custom')
})

test('custom limits accept decimals with a comma or a point', () => {
  expect(parseMegabytes('7.5')).toBe(7.5)
  expect(parseMegabytes(' 7,5 ')).toBe(7.5)
})

test('custom limits outside the supported range are rejected', () => {
  expect(parseMegabytes('0.1')).toBeNull()
  expect(parseMegabytes('5000')).toBeNull()
  expect(parseMegabytes('')).toBeNull()
  expect(parseMegabytes('abc')).toBeNull()
  expect(parseMegabytes('0x10')).toBeNull()
  expect(parseMegabytes('1e3')).toBeNull()
  expect(parseMegabytes('0.25')).toBe(0.25)
  expect(parseMegabytes('4096')).toBe(4096)
})
