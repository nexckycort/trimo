import { describe, expect, test } from 'bun:test'
import { toEngineTimeline } from './engine.ts'
import { filterIntensityOf, setClipFilterIntensity } from './filters.ts'
import {
  imageAsset,
  overlayOn,
  projectWith,
  videoAsset,
} from './fixtures.test-support.ts'
import type { Lut } from './look-schema.ts'
import {
  addLut,
  applyHslLut,
  chooseClipFilter,
  chooseClipLut,
  copyClipLookToAll,
  copyClipMaskToAll,
  DEFAULT_CHROMA,
  NEUTRAL_ADJUSTMENTS,
  resetAdjustments,
  setAdjustment,
  setAdjustments,
  setClipLut,
  setMask,
  setOverlayBlend,
  setOverlayChroma,
} from './look.ts'
import { DEFAULT_MASK, engineMask } from './mask.ts'
import { toProjectArchive } from './project-archive.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import type { Project } from './project.ts'

const clip = { kind: 'clip', id: 'clip-a' } as const
const overlay = { kind: 'overlay', id: 'o1' } as const

const lut: Lut = {
  id: 'lut1',
  uri: 'file:///luts/lut1.cube',
  name: 'Teal',
  size: 33,
}

const withOverlay = (): Project => {
  const base = projectWith(
    videoAsset('a', 2_000_000),
    videoAsset('b', 1_000_000)
  )
  return {
    ...base,
    assets: { ...base.assets, photo: imageAsset('photo') },
    overlays: [overlayOn('o1', 'photo', 0, 1_000_000)],
  }
}

describe('setAdjustment', () => {
  test('starts from neutral and sets one value', () => {
    const project = setAdjustment(withOverlay(), clip, 'contrast', 0.3)

    expect(project.clips[0]?.adjust).toEqual({
      ...NEUTRAL_ADJUSTMENTS,
      contrast: 0.3,
    })
  })

  test('adjusts overlays too', () => {
    const project = setAdjustment(withOverlay(), overlay, 'vignette', 0.5)

    expect(project.overlays[0]?.adjust?.vignette).toBe(0.5)
  })

  test('clamps to -1..1', () => {
    const project = setAdjustment(withOverlay(), clip, 'brightness', 3)

    expect(project.clips[0]?.adjust?.brightness).toBe(1)
  })

  test('returns the same project when the value is unchanged', () => {
    const project = withOverlay()

    expect(setAdjustment(project, clip, 'tint', 0)).toBe(project)
    expect(
      setAdjustment(project, { kind: 'clip', id: 'gone' }, 'tint', 1)
    ).toBe(project)
  })

  test('keeps the untouched clips by reference', () => {
    const before = withOverlay()
    const after = setAdjustment(before, clip, 'saturation', -0.4)

    expect(after.clips[1]).toBe(before.clips[1])
  })
})

describe('resetAdjustments', () => {
  test('returns every value to neutral', () => {
    const adjusted = setAdjustment(withOverlay(), clip, 'temperature', 0.6)

    expect(resetAdjustments(adjusted, clip).clips[0]?.adjust).toEqual(
      NEUTRAL_ADJUSTMENTS
    )
  })

  test('returns the same project when already neutral', () => {
    const project = withOverlay()

    expect(resetAdjustments(project, overlay)).toBe(project)
  })
})

describe('pasting adjustments', () => {
  const graded = setAdjustment(
    setAdjustment(withOverlay(), clip, 'exposure', 0.4),
    clip,
    'temperature',
    -0.2
  )
  const copied = graded.clips[0]?.adjust ?? NEUTRAL_ADJUSTMENTS

  test('copies every value onto another clip and leaves its filter alone', () => {
    const filtered = chooseClipFilter(graded, 'clip-b', 'mono')
    const pasted = setAdjustments(
      filtered,
      { kind: 'clip', id: 'clip-b' },
      copied
    )

    expect(pasted.clips[1]?.adjust).toEqual(copied)
    expect(pasted.clips[1]?.filter).toBe('mono')
    expect(pasted.clips[0]).toBe(filtered.clips[0])
  })

  test('copies them onto an overlay', () => {
    expect(setAdjustments(graded, overlay, copied).overlays[0]?.adjust).toEqual(
      copied
    )
  })
})

describe('LUTs', () => {
  test('a clip uses an imported LUT', () => {
    const project = setClipLut(addLut(withOverlay(), lut), 'clip-a', {
      lutId: 'lut1',
      intensity: 0.7,
    })

    expect(project.clips[0]?.lut).toEqual({ lutId: 'lut1', intensity: 0.7 })
  })

  test('an unknown LUT is ignored', () => {
    const project = withOverlay()

    expect(setClipLut(project, 'clip-a', { lutId: 'nope', intensity: 1 })).toBe(
      project
    )
  })

  test('null removes the LUT and an equal LUT changes nothing', () => {
    const project = setClipLut(addLut(withOverlay(), lut), 'clip-a', {
      lutId: 'lut1',
      intensity: 1,
    })

    expect(setClipLut(project, 'clip-a', { lutId: 'lut1', intensity: 1 })).toBe(
      project
    )
    expect(setClipLut(project, 'clip-a', null).clips[0]?.lut).toBeNull()
  })

  test('adding the same LUT twice changes nothing', () => {
    const project = addLut(withOverlay(), lut)

    expect(addLut(project, lut)).toBe(project)
  })
})

describe('applyHslLut', () => {
  const hsl = { ...lut, id: 'hsl', uri: 'luts/hsl.cube', name: 'HSL' }

  test('replaces a filter at full intensity and preserves adjustments and other clips', () => {
    const project = setAdjustment(
      chooseClipFilter(withOverlay(), clip.id, 'warm'),
      clip,
      'temperature',
      0.35
    )
    const graded = applyHslLut(project, clip.id, hsl, null)

    expect(graded.clips[0]).toMatchObject({
      filter: null,
      lut: { lutId: hsl.id, intensity: 1 },
    })
    expect(graded.clips[0]?.adjust).toBe(project.clips[0]?.adjust)
    expect(graded.clips[1]).toBe(project.clips[1])
    expect(toEngineTimeline(graded).segments[0]?.lut).toEqual({
      uri: hsl.uri,
      intensity: 1,
    })
    expect(
      toProjectArchive(graded, { appVersion: '1.0', now: 0 }).media.map(
        (entry) => entry.uri
      )
    ).toContain(hsl.uri)
  })

  test('a missing clip leaves the project untouched', () => {
    const project = withOverlay()
    expect(applyHslLut(project, 'missing', hsl, null)).toBe(project)
  })

  test('re-editing drops only the superseded LUT and leaves the previous snapshot intact', () => {
    const project = applyHslLut(addLut(withOverlay(), lut), clip.id, hsl, null)
    const next = { ...hsl, id: 'next', uri: 'luts/next.cube' }
    const graded = applyHslLut(project, clip.id, next, hsl.id)

    expect(graded.luts).toEqual({ [lut.id]: lut, [next.id]: next })
    expect(project.luts?.[hsl.id]).toBe(hsl)
    expect(applyHslLut(graded, clip.id, next, next.id)).toBe(graded)
  })

  test('keeps a superseded LUT used by another clip', () => {
    const project = copyClipLookToAll(
      applyHslLut(withOverlay(), clip.id, hsl, null),
      clip.id
    )
    const graded = applyHslLut(project, clip.id, lut, hsl.id)

    expect(graded.luts?.[hsl.id]).toBe(hsl)
    expect(graded.clips[1]).toBe(project.clips[1])
  })
})

describe('choosing a filter or a LUT', () => {
  const teal = { lutId: 'lut1', intensity: 1 }

  test('a LUT replaces the preset filter and a preset replaces the LUT', () => {
    const filtered = chooseClipFilter(
      addLut(withOverlay(), lut),
      'clip-a',
      'sepia'
    )
    const graded = chooseClipLut(filtered, 'clip-a', teal)

    expect(graded.clips[0]).toMatchObject({ filter: null, lut: teal })
    expect(chooseClipFilter(graded, 'clip-a', 'mono').clips[0]).toMatchObject({
      filter: 'mono',
      lut: null,
    })
  })

  test('choosing the current look changes nothing', () => {
    const project = chooseClipLut(addLut(withOverlay(), lut), 'clip-a', teal)

    expect(chooseClipLut(project, 'clip-a', { ...teal })).toBe(project)

    const plain = withOverlay()

    expect(chooseClipFilter(plain, 'clip-a', null)).toBe(plain)
  })

  test('copies the look of one clip to every clip', () => {
    const project = copyClipLookToAll(
      chooseClipLut(addLut(withOverlay(), lut), 'clip-a', teal),
      'clip-a'
    )

    expect(project.clips.map((item) => item.lut)).toEqual([teal, teal])
  })

  test('copies a preset filter with its intensity to every clip', () => {
    const source = setClipFilterIntensity(
      chooseClipFilter(withOverlay(), 'clip-a', 'vivid'),
      'clip-a',
      0.4
    )
    const project = copyClipLookToAll(source, 'clip-a')

    expect(
      project.clips.map((item) => [item.filter, filterIntensityOf(item)])
    ).toEqual([
      ['vivid', 0.4],
      ['vivid', 0.4],
    ])
    expect(copyClipLookToAll(project, 'clip-a')).toBe(project)
  })
})

describe('copying a mask to every clip', () => {
  const line = {
    ...DEFAULT_MASK,
    shape: 'linear',
    y: 0.8,
    rotation: -7,
  } as const

  test('gives every clip the mask with its place and leaves overlays alone', () => {
    const masked = setMask(withOverlay(), clip, line)
    const project = copyClipMaskToAll(masked, clip.id)

    expect(project.clips.map((item) => item.mask)).toEqual([line, line])
    expect(project.overlays).toBe(masked.overlays)
    expect(copyClipMaskToAll(project, clip.id)).toBe(project)
  })

  test('a clip without a mask clears the others', () => {
    const masked = copyClipMaskToAll(
      setMask(withOverlay(), clip, line),
      clip.id
    )
    const cleared = copyClipMaskToAll(setMask(masked, clip, null), clip.id)

    expect(cleared.clips.map((item) => item.mask)).toEqual([null, null])
  })

  test('changes nothing for an unknown clip or when no clip has a mask', () => {
    const project = withOverlay()

    expect(copyClipMaskToAll(project, 'missing')).toBe(project)
    expect(copyClipMaskToAll(project, clip.id)).toBe(project)
  })
})

describe('overlay keying, masks and blending', () => {
  test('sets and clears a chroma key', () => {
    const keyed = setOverlayChroma(withOverlay(), 'o1', DEFAULT_CHROMA)

    expect(keyed.overlays[0]?.chroma).toEqual(DEFAULT_CHROMA)
    expect(setOverlayChroma(keyed, 'o1', { ...DEFAULT_CHROMA })).toBe(keyed)
    expect(setOverlayChroma(keyed, 'o1', null).overlays[0]?.chroma).toBeNull()
  })

  test('sets a mask', () => {
    const mask = { ...DEFAULT_MASK, shape: 'heart', invert: true } as const
    const masked = setMask(withOverlay(), overlay, mask)

    expect(masked.overlays[0]?.mask).toEqual(mask)
    expect(setMask(masked, overlay, { ...mask })).toBe(masked)
  })

  test('normal is the default blend mode', () => {
    const project = withOverlay()

    expect(setOverlayBlend(project, 'o1', 'normal')).toBe(project)
    expect(setOverlayBlend(project, 'o1', 'screen').overlays[0]?.blend).toBe(
      'screen'
    )
  })
})

describe('the engine timeline', () => {
  test('sends neutral looks for untouched items', () => {
    const timeline = toEngineTimeline(withOverlay())

    expect(timeline.segments[0]).toMatchObject({
      adjust: NEUTRAL_ADJUSTMENTS,
      lut: null,
    })
    expect(timeline.overlays[0]).toMatchObject({
      adjust: NEUTRAL_ADJUSTMENTS,
      chroma: null,
      mask: null,
      blend: 'normal',
    })
  })

  test('resolves the LUT file and skips a LUT at zero intensity', () => {
    const project = addLut(withOverlay(), lut)
    const strong = setClipLut(project, 'clip-a', {
      lutId: 'lut1',
      intensity: 0.5,
    })
    const off = setClipLut(project, 'clip-a', { lutId: 'lut1', intensity: 0 })

    expect(toEngineTimeline(strong).segments[0]?.lut).toEqual({
      uri: lut.uri,
      intensity: 0.5,
    })
    expect(toEngineTimeline(off).segments[0]?.lut).toBeNull()
  })

  test('sends overlay keys, masks and blend modes', () => {
    const project = setOverlayBlend(
      setMask(
        setOverlayChroma(withOverlay(), 'o1', DEFAULT_CHROMA),
        overlay,
        DEFAULT_MASK
      ),
      'o1',
      'multiply'
    )

    expect(toEngineTimeline(project).overlays[0]).toMatchObject({
      chroma: DEFAULT_CHROMA,
      mask: engineMask(DEFAULT_MASK, { width: 1080, height: 1920 }),
      blend: 'multiply',
    })
  })
})

const looked = () =>
  setOverlayChroma(
    setClipLut(
      setAdjustment(addLut(withOverlay(), lut), clip, 'contrast', -0.2),
      'clip-a',
      { lutId: 'lut1', intensity: 0.8 }
    ),
    'o1',
    DEFAULT_CHROMA
  )

describe('project files with looks', () => {
  test('round-trip through JSON', () => {
    const project = looked()

    expect(decodeProject(encodeProject(project))).toEqual({
      _tag: 'Ok',
      project,
      migratedFrom: null,
    })
  })

  test('out-of-range adjustments, unknown shapes and bad colors are corrupt', () => {
    const json = encodeProject(looked())

    expect(
      decodeProject(json.replace('"contrast":-0.2', '"contrast":-2'))._tag
    ).toBe('Corrupt')
    expect(decodeProject(json.replace('#00ff00', 'green'))._tag).toBe('Corrupt')
    expect(
      decodeProject(
        encodeProject(setMask(looked(), overlay, DEFAULT_MASK)).replace(
          '"circle"',
          '"blob"'
        )
      )._tag
    ).toBe('Corrupt')
  })
})
