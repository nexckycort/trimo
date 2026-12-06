import { describe, expect, test } from 'bun:test'
import {
  addFilterSegment,
  addOverlay,
  type Asset,
  insertClips,
  type Project,
} from '@trimo/core'
import { threeClips, video } from '../timeline/fixtures.test-support'
import {
  hasVisualSize,
  isReversedSelected,
  isVideoSelected,
  selectedClipOf,
  selectedFilterOf,
  selectedOverlayOf,
} from './selected'

const photo: Asset = {
  id: 'photo',
  uri: 'opfs://photo.jpg',
  kind: 'image',
  durationUs: 0,
  width: 100,
  height: 100,
}

const project = insertClips(threeClips(), [{ clipId: 'p', asset: photo }], 0)

const reversed = (source: Project): Project => ({
  ...source,
  clips: source.clips.map((clip) =>
    clip.id === 'a'
      ? { ...clip, reversed: { assetId: 'a', inUs: 0, outUs: 2_000_000 } }
      : clip
  ),
})

describe('clip tool rules', () => {
  test('finds the selected clip only for a clip selection', () => {
    expect(
      selectedClipOf({ project, selection: { scope: 'clip', id: 'b' } })?.id
    ).toBe('b')
    expect(
      selectedClipOf({ project, selection: { scope: 'transition', id: 'b' } })
    ).toBeUndefined()
  })

  test('enables video tools for a video clip, not a photo', () => {
    expect(
      isVideoSelected({ project, selection: { scope: 'clip', id: 'a' } })
    ).toBe(true)
    expect(
      isVideoSelected({ project, selection: { scope: 'clip', id: 'p' } })
    ).toBe(false)
    expect(isVideoSelected({ project, selection: null })).toBe(false)
  })

  test('enables Reverse only to undo a reverse made on the phone', () => {
    const selection = { scope: 'clip', id: 'a' } as const
    expect(isReversedSelected({ project, selection })).toBe(false)
    expect(isReversedSelected({ project: reversed(project), selection })).toBe(
      true
    )
  })

  test('finds overlays and filter layers only in their own scope', () => {
    const layered = addFilterSegment(
      addOverlay(project, photo, 'o', 0),
      'f',
      0,
      'vivid'
    )
    expect(
      selectedOverlayOf({
        project: layered,
        selection: { scope: 'overlay', id: 'o' },
      })?.assetId
    ).toBe('photo')
    expect(
      selectedOverlayOf({
        project: layered,
        selection: { scope: 'clip', id: 'o' },
      })
    ).toBeUndefined()
    expect(
      selectedFilterOf({
        project: layered,
        selection: { scope: 'filter', id: 'f' },
      })?.kind
    ).toBe('vivid')
  })

  test('framing needs media with a known size', () => {
    const sized = { scope: 'clip', id: 'a' } as const
    expect(hasVisualSize({ project, selection: sized })).toBe(true)
    const unsized: Project = {
      ...project,
      assets: { ...project.assets, a: { ...video('a', 2_000_000), width: 0 } },
    }
    expect(hasVisualSize({ project: unsized, selection: sized })).toBe(false)
  })
})
