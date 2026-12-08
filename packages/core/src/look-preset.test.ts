import { describe, expect, test } from 'bun:test'
import { setClipFilterIntensity } from './filters.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import {
  addLookPreset,
  applyClipLook,
  clipLookOf,
  decodeLookPresets,
  deleteLookPreset,
  encodeLookPresets,
  type LookPreset,
  renameLookPreset,
} from './look-preset.ts'
import type { Lut } from './look-schema.ts'
import {
  addLut,
  chooseClipFilter,
  chooseClipLut,
  NEUTRAL_ADJUSTMENTS,
  setAdjustment,
} from './look.ts'
import type { Project } from './project.ts'

const clip = { kind: 'clip', id: 'clip-a' } as const

const lut: Lut = {
  id: 'lut1',
  uri: 'file:///luts/lut1.cube',
  name: 'Teal',
  size: 33,
}

const twoClips = () =>
  projectWith(videoAsset('a', 2_000_000), videoAsset('b', 1_000_000))

const filtered = () =>
  setAdjustment(
    setClipFilterIntensity(
      chooseClipFilter(twoClips(), 'clip-a', 'tealOrange'),
      'clip-a',
      0.6
    ),
    clip,
    'shadows',
    0.3
  )

const clipA = (project: Project) => {
  const found = project.clips[0]
  if (!found) throw new Error('no clip')
  return found
}

const preset = (id: string, name: string): LookPreset => ({
  id,
  name,
  filter: 'mono',
  filterIntensity: 0.5,
  lut: null,
  adjust: { ...NEUTRAL_ADJUSTMENTS, fade: 0.4 },
})

describe('clipLookOf', () => {
  test('reads the filter, its intensity and the adjustments', () => {
    const project = filtered()

    expect(clipLookOf(clipA(project), project.luts)).toEqual({
      filter: 'tealOrange',
      filterIntensity: 0.6,
      lut: null,
      adjust: { ...NEUTRAL_ADJUSTMENTS, shadows: 0.3 },
    })
  })

  test('carries the LUT itself so another project can use it', () => {
    const project = chooseClipLut(addLut(twoClips(), lut), 'clip-a', {
      lutId: 'lut1',
      intensity: 0.8,
    })

    expect(clipLookOf(clipA(project), project.luts).lut).toEqual({
      lut,
      intensity: 0.8,
    })
  })
})

describe('applyClipLook', () => {
  test('copies a look onto another clip', () => {
    const source = filtered()
    const look = clipLookOf(clipA(source), source.luts)
    const project = applyClipLook(source, 'clip-b', look)
    const clipB = project.clips[1]
    if (!clipB) throw new Error('no clip')

    expect(clipLookOf(clipB, project.luts)).toEqual(look)
    expect(project.clips[0]).toBe(source.clips[0])
  })

  test('imports the LUT into a project that lacks it', () => {
    const project = applyClipLook(twoClips(), 'clip-a', {
      filter: null,
      filterIntensity: 1,
      lut: { lut, intensity: 0.5 },
      adjust: NEUTRAL_ADJUSTMENTS,
    })

    expect(project.luts?.lut1).toEqual(lut)
    expect(project.clips[0]?.lut).toEqual({ lutId: 'lut1', intensity: 0.5 })
  })

  test('a filter look replaces a LUT', () => {
    const withLut = chooseClipLut(addLut(twoClips(), lut), 'clip-a', {
      lutId: 'lut1',
      intensity: 1,
    })
    const project = applyClipLook(withLut, 'clip-a', preset('p', 'Mono'))

    expect(project.clips[0]).toMatchObject({
      filter: 'mono',
      filterIntensity: 0.5,
      lut: null,
      adjust: { ...NEUTRAL_ADJUSTMENTS, fade: 0.4 },
    })
  })

  test('returns the same project when the clip already has the look', () => {
    const project = filtered()
    const look = clipLookOf(clipA(project), project.luts)

    expect(applyClipLook(project, 'clip-a', look)).toBe(project)
    expect(applyClipLook(project, 'gone', look)).toBe(project)
  })
})

describe('the preset list', () => {
  test('adds the newest first with a trimmed name', () => {
    const presets = addLookPreset([preset('a', 'A')], preset('b', '  Night  '))

    expect(presets.map((item) => [item.id, item.name])).toEqual([
      ['b', 'Night'],
      ['a', 'A'],
    ])
  })

  test('a blank name is not saved or renamed to', () => {
    const presets = [preset('a', 'A')]

    expect(addLookPreset(presets, preset('b', '   '))).toEqual(presets)
    expect(renameLookPreset(presets, 'a', ' ')).toEqual(presets)
  })

  test('renames and deletes by id', () => {
    const presets = [preset('a', 'A'), preset('b', 'B')]

    expect(renameLookPreset(presets, 'b', 'Warm').at(1)?.name).toBe('Warm')
    expect(deleteLookPreset(presets, 'a').map((item) => item.id)).toEqual(['b'])
  })
})

describe('saved presets', () => {
  test('survive a save', () => {
    const presets = [preset('a', 'A'), preset('b', 'B')]

    expect(decodeLookPresets(encodeLookPresets(presets))).toEqual(presets)
  })

  test('a damaged file has no presets', () => {
    expect(decodeLookPresets('{"presets":[')).toEqual([])
  })

  test('a preset this version cannot read is dropped, the rest are kept', () => {
    const json = encodeLookPresets([preset('a', 'A'), preset('b', 'B')])

    expect(
      decodeLookPresets(json.replace('"filter":"mono"', '"filter":"neon"'))
    ).toEqual([preset('b', 'B')])
  })

  test('presets saved before the newer adjustments open with them at zero', () => {
    const json = JSON.stringify({
      presets: [
        {
          ...preset('a', 'A'),
          adjust: {
            brightness: 0,
            contrast: 0.2,
            saturation: 0,
            temperature: 0,
            tint: 0,
            vignette: 0,
          },
        },
      ],
    })

    expect(decodeLookPresets(json).at(0)?.adjust).toEqual({
      ...NEUTRAL_ADJUSTMENTS,
      contrast: 0.2,
    })
  })
})
