import { describe, expect, test } from 'bun:test'
import { cueLabel } from './cue'

describe('cueLabel', () => {
  test('whole seconds have no decimals', () => {
    expect(cueLabel(3_000_000, '.')).toBe('00:03')
  })

  test('shows tenths of a second when the cue has them', () => {
    expect(cueLabel(3_500_000, '.')).toBe('00:03.5')
    expect(cueLabel(63_700_100, ',')).toBe('01:03,7')
  })

  test('cuts a longer cue to tenths instead of rounding it', () => {
    expect(cueLabel(1_315_151, '.')).toBe('00:01.3')
    expect(cueLabel(2_999_999, '.')).toBe('00:02.9')
  })

  test('drops a fraction smaller than a tenth', () => {
    expect(cueLabel(3_040_000, '.')).toBe('00:03')
  })
})
