import { describe, expect, test } from 'bun:test'
import { FILTER_KINDS, setClipFilter, setFilterForAllClips } from './filters.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { FilterKind } from './project.ts'

const twoClips = () =>
  projectWith(videoAsset('a', 1_000_000), videoAsset('b', 1_000_000))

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
})

describe('setFilterForAllClips', () => {
  test('sets the filter of every clip', () => {
    const project = setFilterForAllClips(twoClips(), 'fade')

    expect(project.clips.map((clip) => clip.filter)).toEqual(['fade', 'fade'])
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
