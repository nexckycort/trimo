import { describe, expect, test } from 'bun:test'
import { duplicateClip } from './clip-timing.ts'
import { toEngineTimeline } from './engine.ts'
import {
  DEFAULT_FILTER_INTENSITY,
  FILTER_KINDS,
  filterIntensityOf,
  setClipFilter,
  setClipFilterIntensity,
  setFilterForAllClips,
} from './filters.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import { FilterKind } from './project.ts'
import { splitClip } from './timeline.ts'

const twoClips = () =>
  projectWith(videoAsset('a', 1_000_000), videoAsset('b', 1_000_000))

const sepia = () => setClipFilter(twoClips(), 'clip-a', 'sepia')

describe('FILTER_KINDS', () => {
  test('lists every filter kind once', () => {
    expect(FILTER_KINDS.toSorted()).toEqual(FilterKind.literals.toSorted())
  })
})

describe('setClipFilter', () => {
  test('sets the filter of one clip only', () => {
    const project = setClipFilter(twoClips(), 'clip-a', 'sepia')

    expect(project.clips.map((clip) => clip.filter)).toEqual(['sepia', null])
  })

  test('clears a filter with null', () => {
    const filtered = setClipFilter(twoClips(), 'clip-a', 'mono')

    expect(setClipFilter(filtered, 'clip-a', null).clips[0]?.filter).toBeNull()
  })

  test('keeps the untouched clips by reference', () => {
    const before = twoClips()
    const after = setClipFilter(before, 'clip-a', 'warm')

    expect(after.clips[1]).toBe(before.clips[1])
  })

  test('returns the same project when the filter is unchanged', () => {
    const project = setClipFilter(twoClips(), 'clip-a', 'cool')

    expect(setClipFilter(project, 'clip-a', 'cool')).toBe(project)
  })

  test('returns the same project when the clip is missing', () => {
    const project = twoClips()

    expect(setClipFilter(project, 'missing', 'vivid')).toBe(project)
  })

  test('choosing another filter resets its intensity', () => {
    const faded = setClipFilterIntensity(
      setClipFilter(twoClips(), 'clip-a', 'sepia'),
      'clip-a',
      0.3
    )
    const project = setClipFilter(faded, 'clip-a', 'mono')

    expect(project.clips.map(filterIntensityOf)).toEqual([
      DEFAULT_FILTER_INTENSITY,
      DEFAULT_FILTER_INTENSITY,
    ])
  })
})

describe('setClipFilterIntensity', () => {
  test('a clip without an intensity is at full strength', () => {
    expect(twoClips().clips.map(filterIntensityOf)).toEqual([1, 1])
  })

  test('sets the intensity of one clip only', () => {
    const before = sepia()
    const after = setClipFilterIntensity(before, 'clip-a', 0.4)

    expect(after.clips[0]?.filterIntensity).toBe(0.4)
    expect(after.clips[1]).toBe(before.clips[1])
  })

  test('clamps the intensity between 0 and 1', () => {
    expect(
      setClipFilterIntensity(sepia(), 'clip-a', 2).clips[0]?.filterIntensity
    ).toBe(1)
    expect(
      setClipFilterIntensity(sepia(), 'clip-a', -1).clips[0]?.filterIntensity
    ).toBe(0)
  })

  test('returns the same project when nothing changes', () => {
    const project = sepia()
    const half = setClipFilterIntensity(project, 'clip-a', 0.5)

    expect(setClipFilterIntensity(project, 'clip-a', 1)).toBe(project)
    expect(setClipFilterIntensity(half, 'clip-a', 0.5)).toBe(half)
    expect(setClipFilterIntensity(project, 'missing', 0.5)).toBe(project)
  })

  test('a clip without a filter has no intensity to change', () => {
    const project = twoClips()

    expect(setClipFilterIntensity(project, 'clip-a', 0.5)).toBe(project)
  })

  test('split and duplicated clips keep the intensity', () => {
    const project = setClipFilterIntensity(sepia(), 'clip-a', 0.6)

    expect(
      splitClip(project, 500_000, 'split').clips.map(filterIntensityOf)
    ).toEqual([0.6, 0.6, 1])
    expect(
      duplicateClip(project, 'clip-a', 'copy').clips.map(filterIntensityOf)
    ).toEqual([0.6, 0.6, 1])
  })

  test('the engine gets the intensity and skips a filter at zero', () => {
    const project = sepia()

    expect(toEngineTimeline(project).segments[0]?.filter).toEqual({
      kind: 'sepia',
      intensity: 1,
    })
    expect(
      toEngineTimeline(setClipFilterIntensity(project, 'clip-a', 0.25))
        .segments[0]?.filter
    ).toEqual({ kind: 'sepia', intensity: 0.25 })
    expect(
      toEngineTimeline(setClipFilterIntensity(project, 'clip-a', 0)).segments[0]
        ?.filter
    ).toBeNull()
    expect(toEngineTimeline(project).segments[1]?.filter).toBeNull()
  })

  test('round-trips through a project file and rejects out-of-range values', () => {
    const project = setClipFilterIntensity(sepia(), 'clip-a', 0.7)
    const json = encodeProject(project)

    expect(decodeProject(json)).toEqual({
      _tag: 'Ok',
      project,
      migratedFrom: null,
    })
    expect(
      decodeProject(
        json.replace('"filterIntensity":0.7', '"filterIntensity":2')
      )._tag
    ).toBe('Corrupt')
  })
})

describe('setFilterForAllClips', () => {
  test('sets the filter of every clip', () => {
    const project = setFilterForAllClips(twoClips(), 'fade')

    expect(project.clips.map((clip) => clip.filter)).toEqual(['fade', 'fade'])
  })

  test('resets the intensity of the clips it changes', () => {
    const faded = setClipFilterIntensity(
      setClipFilter(twoClips(), 'clip-a', 'warm'),
      'clip-a',
      0.2
    )

    expect(
      setFilterForAllClips(faded, 'cool').clips.map(filterIntensityOf)
    ).toEqual([1, 1])
  })

  test('keeps clips that already have the filter by reference', () => {
    const before = setClipFilter(twoClips(), 'clip-b', 'mono')
    const after = setFilterForAllClips(before, 'mono')

    expect(after.clips[1]).toBe(before.clips[1])
  })

  test('returns the same project when every clip already has the filter', () => {
    const project = setFilterForAllClips(twoClips(), 'warm')

    expect(setFilterForAllClips(project, 'warm')).toBe(project)
  })
})
