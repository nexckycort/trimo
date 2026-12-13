import { describe, expect, test } from 'bun:test'
import {
  decodeSharedPreset,
  encodeSharedPreset,
  NEUTRAL_ADJUSTMENTS,
} from '@trimo/core'
import { presetCodeOf } from './shared-preset-code'

const look = {
  name: 'Matte',
  filter: 'mono' as const,
  filterIntensity: 0.5,
  lut: null,
  adjust: { ...NEUTRAL_ADJUSTMENTS, fade: 0.3 },
}

const code = encodeSharedPreset(look) ?? ''

describe('presetCodeOf', () => {
  test('reads the d parameter of a /f?d= link', () => {
    expect(presetCodeOf({ d: 'from-param' }, '')).toBe('from-param')
  })

  test('falls back to the fragment of a landing-style /f/#code link', () => {
    expect(presetCodeOf({}, '#from-hash')).toBe('from-hash')
  })

  test('prefers the parameter over the fragment', () => {
    expect(presetCodeOf({ d: 'from-param' }, '#ignored')).toBe('from-param')
  })

  test('a code made by the share link decodes back to the preset', () => {
    expect(decodeSharedPreset(presetCodeOf({ d: code }, ''))).toEqual({
      _tag: 'Ok',
      preset: look,
    })
    expect(decodeSharedPreset(presetCodeOf({}, `#${code}`))._tag).toBe('Ok')
  })

  test('a missing code decodes as invalid', () => {
    expect(decodeSharedPreset(presetCodeOf({}, ''))._tag).toBe('Invalid')
  })
})
