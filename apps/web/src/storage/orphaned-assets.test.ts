import { describe, expect, test } from 'bun:test'
import { type Asset, encodeLookPresets, NEUTRAL_ADJUSTMENTS } from '@trimo/core'
import { orphanedAssets } from './orphaned-assets'

const asset = (id: string): Asset => ({
  id,
  uri: `file:///media/${id}.mp4`,
  kind: 'video',
  durationUs: 1_000_000,
  width: 1920,
  height: 1080,
})

const first = asset('6f1c2a7e-0d3b-4f5e-9a8b-1c2d3e4f5a6b')
const second = asset('a9b8c7d6-e5f4-4a3b-8c2d-1e0f9a8b7c6d')

describe('orphanedAssets', () => {
  test('returns every asset when no other project exists', () => {
    expect(orphanedAssets([first, second], [])).toEqual([first, second])
  })

  test('keeps the assets another project references', () => {
    const other = JSON.stringify({ assets: { [second.id]: second } })

    expect(orphanedAssets([first, second], [other])).toEqual([first])
  })

  test('keeps the assets a file it cannot decode references', () => {
    const damaged = `{"version":99,"assets":{"${first.id}":`

    expect(orphanedAssets([first], [damaged])).toEqual([])
  })

  test('keeps a LUT a saved look preset carries', () => {
    const lut = { id: first.id, uri: 'luts/teal.cube', name: 'Teal', size: 33 }
    const presets = encodeLookPresets([
      {
        id: 'p1',
        name: 'Teal',
        filter: null,
        filterIntensity: 1,
        lut: { lut, intensity: 1 },
        adjust: NEUTRAL_ADJUSTMENTS,
      },
    ])

    expect(orphanedAssets([lut, second], [presets])).toEqual([second])
  })
})
