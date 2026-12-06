import { describe, expect, test } from 'bun:test'
import { type Asset, insertClips, type Project } from '@trimo/core'
import { threeClips } from '../timeline/fixtures.test-support'
import { isReversedSelected, isVideoSelected, selectedClipOf } from './selected'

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
})
