import { describe, expect, test } from 'bun:test'
import { parseCue } from './cue.ts'

describe('parseCue', () => {
  test('a blank field clears the cue', () => {
    expect(parseCue('')).toBeNull()
    expect(parseCue('   ')).toBeNull()
  })

  test('reads seconds with a dot or a comma', () => {
    expect(parseCue('3')).toBe(3_000_000)
    expect(parseCue(' 3.5 ')).toBe(3_500_000)
    expect(parseCue('3,25')).toBe(3_250_000)
    expect(parseCue('0.000001')).toBe(1)
  })

  test('rejects more than six decimals', () => {
    expect(parseCue('1.0000001')).toBe('invalid')
  })

  test('rejects negatives and text', () => {
    expect(parseCue('-1')).toBe('invalid')
    expect(parseCue('1e3')).toBe('invalid')
    expect(parseCue('1.')).toBe('invalid')
    expect(parseCue('abc')).toBe('invalid')
  })

  test('rejects a value too large to store as a safe integer', () => {
    expect(parseCue('9'.repeat(17))).toBe('invalid')
  })
})
