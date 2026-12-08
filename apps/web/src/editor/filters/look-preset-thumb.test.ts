import { describe, expect, test } from 'bun:test'
import { type ClipLook, NEUTRAL_ADJUSTMENTS } from '@trimo/core'
import { presetThumb } from './look-preset-thumb'

const look = (change: Partial<ClipLook>): ClipLook => ({
  filter: null,
  filterIntensity: 1,
  lut: null,
  adjust: NEUTRAL_ADJUSTMENTS,
  ...change,
})

const lut = {
  lut: { id: 'teal', uri: 'luts/teal.cube', name: 'Teal', size: 33 },
  intensity: 0.8,
}

describe('presetThumb', () => {
  test('shows the swatch of a preset with a filter', () => {
    expect(presetThumb(look({ filter: 'sepia' }))).toEqual({
      kind: 'filter',
      filter: 'sepia',
    })
  })

  test('shows a LUT icon for a preset with a LUT', () => {
    expect(presetThumb(look({ lut }))).toEqual({ kind: 'lut' })
  })

  test('shows an adjust icon for a preset with only adjustments', () => {
    expect(
      presetThumb(look({ adjust: { ...NEUTRAL_ADJUSTMENTS, exposure: 0.4 } }))
    ).toEqual({ kind: 'adjust' })
  })
})
