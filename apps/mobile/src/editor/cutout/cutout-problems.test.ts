import { describe, expect, test } from 'bun:test'
import { cutoutProblemOf } from './cutout-problems'

describe('cutoutProblemOf', () => {
  test('names the problems the engine reports', () => {
    expect(cutoutProblemOf({ code: 'ERR_CUTOUT_NO_PERSON' })).toBe('noPerson')
    expect(cutoutProblemOf({ code: 'ERR_CUTOUT_UNSUPPORTED' })).toBe(
      'unsupported'
    )
  })

  test('a cancelled cutout is not a problem', () => {
    expect(cutoutProblemOf({ code: 'ERR_CUTOUT_CANCELLED' })).toBeNull()
  })

  test('anything else failed', () => {
    expect(cutoutProblemOf({ code: 'ERR_CUTOUT_FAILED' })).toBe('failed')
    expect(cutoutProblemOf(new Error('boom'))).toBe('failed')
  })
})
