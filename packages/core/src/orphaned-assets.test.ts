import { describe, expect, test } from 'bun:test'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { encodeLookPresets } from './look-preset.ts'
import { NEUTRAL_ADJUSTMENTS } from './look.ts'
import { orphanedAssets, storedFiles } from './orphaned-assets.ts'

const first = videoAsset('6f1c2a7e-0d3b-4f5e-9a8b-1c2d3e4f5a6b', 1_000_000)
const second = videoAsset('a9b8c7d6-e5f4-4a3b-8c2d-1e0f9a8b7c6d', 1_000_000)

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

test('stored files include media and any imported LUTs and fonts', () => {
  const project = projectWith(first)
  const lut = { id: 'lut', uri: 'luts/teal.cube', name: 'Teal', size: 33 }
  const font = { id: 'font', uri: 'fonts/custom.ttf', name: 'Custom' }
  expect(storedFiles(project)).toEqual([first])
  expect(storedFiles({ ...project, luts: { lut }, fonts: { font } })).toEqual([
    first,
    lut,
    font,
  ])
})
