import { describe, expect, test } from 'bun:test'
import { Schema } from 'effect'
import {
  decodeSharedPreset,
  encodeSharedPreset,
  type SharedPreset,
  sharedPresetAppUrl,
  sharedPresetCode,
  sharedPresetUrl,
  uniquePresetName,
} from './look-preset-link.ts'
import { NEUTRAL_ADJUSTMENTS } from './look.ts'

const matte: SharedPreset = {
  name: 'Mate cálido',
  filter: 'sepia',
  filterIntensity: 0.6,
  lut: null,
  adjust: { ...NEUTRAL_ADJUSTMENTS, exposure: 0.25, fade: 0.4, contrast: -0.1 },
}

const code = (payload: unknown) =>
  Schema.encodeSync(Schema.StringFromBase64Url)(JSON.stringify(payload))

describe('encodeSharedPreset', () => {
  test('round-trips a preset through a URL-safe code', () => {
    const encoded = encodeSharedPreset(matte)

    expect(encoded).toMatch(/^[\w-]+$/)
    expect(decodeSharedPreset(encoded ?? '')).toEqual({
      _tag: 'Ok',
      preset: matte,
    })
  })

  test('leaves the neutral adjustments out of the code', () => {
    const plain = encodeSharedPreset({ ...matte, adjust: NEUTRAL_ADJUSTMENTS })
    const busy = encodeSharedPreset(matte)

    expect(plain?.length).toBeLessThan(busy?.length ?? 0)
  })

  test('refuses a preset that needs a LUT file', () => {
    expect(
      encodeSharedPreset({
        ...matte,
        lut: {
          lut: { id: 'teal', uri: 'luts/teal.cube', name: 'Teal', size: 33 },
          intensity: 1,
        },
      })
    ).toBeNull()
  })
})

describe('decodeSharedPreset', () => {
  test('reports a code from a newer version', () => {
    expect(decodeSharedPreset(code({ v: 2, everything: 'else' }))).toEqual({
      _tag: 'FromNewerVersion',
    })
  })

  test('rejects text that is not a code', () => {
    expect(decodeSharedPreset('not a code!')).toEqual({ _tag: 'Invalid' })
    expect(decodeSharedPreset(code('just a string'))).toEqual({
      _tag: 'Invalid',
    })
  })

  test('rejects an adjustment out of range', () => {
    expect(
      decodeSharedPreset(
        code({ v: 1, n: 'Hot', f: null, i: 1, a: { exposure: 5 } })
      )
    ).toEqual({ _tag: 'Invalid' })
  })

  test('rejects an unknown filter and a blank name', () => {
    expect(
      decodeSharedPreset(code({ v: 1, n: 'X', f: 'laser', i: 1, a: {} }))
    ).toEqual({ _tag: 'Invalid' })
    expect(
      decodeSharedPreset(code({ v: 1, n: '   ', f: null, i: 1, a: {} }))
    ).toEqual({ _tag: 'Invalid' })
  })

  test('ignores adjustments this version does not know', () => {
    const decoded = decodeSharedPreset(
      code({ v: 1, n: 'Later', f: null, i: 1, a: { shadows: 0.2, glow: 1 } })
    )

    expect(decoded).toEqual({
      _tag: 'Ok',
      preset: {
        name: 'Later',
        filter: null,
        filterIntensity: 1,
        lut: null,
        adjust: { ...NEUTRAL_ADJUSTMENTS, shadows: 0.2 },
      },
    })
  })
})

describe('sharedPresetCode', () => {
  test('reads the code from a web link, an app link or the bare code', () => {
    expect(sharedPresetCode(sharedPresetUrl('abc_-1'))).toBe('abc_-1')
    expect(sharedPresetCode(sharedPresetAppUrl('abc_-1'))).toBe('abc_-1')
    expect(sharedPresetCode('  abc_-1 ')).toBe('abc_-1')
  })

  test('returns null for text without a code', () => {
    expect(sharedPresetCode('https://trimo.nyv.app/f/')).toBeNull()
    expect(sharedPresetCode('hello there')).toBeNull()
  })
})

describe('uniquePresetName', () => {
  test('keeps a free name', () => {
    expect(uniquePresetName([{ name: 'Matte' }], 'Warm')).toBe('Warm')
  })

  test('numbers a name that is taken', () => {
    expect(
      uniquePresetName([{ name: 'Matte' }, { name: 'Matte (2)' }], 'Matte')
    ).toBe('Matte (3)')
  })

  test('stays within the name limit', () => {
    const long = 'x'.repeat(40)

    expect(uniquePresetName([{ name: long }], long)).toBe(
      `${'x'.repeat(36)} (2)`
    )
  })
})
