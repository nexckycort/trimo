import { describe, expect, test } from 'bun:test'
import {
  encodeSharedPreset,
  NEUTRAL_ADJUSTMENTS,
  sharedPresetUrl,
} from '@trimo/core'
import { presetFromLink } from './shared-preset-link'

const look = {
  name: 'Matte',
  filter: 'mono' as const,
  filterIntensity: 0.5,
  lut: null,
  adjust: { ...NEUTRAL_ADJUSTMENTS, fade: 0.3 },
}

const link = sharedPresetUrl(encodeSharedPreset(look) ?? '')

describe('presetFromLink', () => {
  test('reads the preset from a pasted share link', () => {
    expect(presetFromLink(` ${link} `, [])).toEqual({
      _tag: 'Ok',
      preset: look,
    })
  })

  test('renames the preset when the name is taken', () => {
    const decoded = presetFromLink(link, [{ name: 'Matte' }])

    expect(decoded._tag === 'Ok' && decoded.preset.name).toBe('Matte (2)')
  })

  test('rejects text that is not a filter link', () => {
    expect(presetFromLink('see you tomorrow', [])).toEqual({ _tag: 'Invalid' })
  })
})
