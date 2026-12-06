import { describe, expect, test } from 'bun:test'
import { addKeyframe, addOverlay, type Asset } from '@trimo/core'
import { threeClips } from '../timeline/fixtures.test-support'
import {
  hasKeyframes,
  keyframeStatus,
  keyframeSubjectOf,
  keyframeTimeNear,
} from './subject'

const photo: Asset = {
  id: 'photo',
  uri: 'media/photo.png',
  kind: 'image',
  durationUs: 0,
  width: 100,
  height: 100,
}

const project = addOverlay(threeClips(), photo, 'o', 1_000_000)

describe('keyframe subject', () => {
  test('places a clip by its position on the main track', () => {
    const subject = keyframeSubjectOf({
      project,
      selection: { scope: 'clip', id: 'b' },
    })
    expect(subject?.target).toEqual({ kind: 'clip', id: 'b' })
    expect(subject?.item.startUs).toBe(2_000_000)
    expect(subject?.item.endUs).toBe(6_000_000)
  })

  test('covers overlays and texts, not audio', () => {
    expect(
      keyframeSubjectOf({ project, selection: { scope: 'overlay', id: 'o' } })
        ?.target.kind
    ).toBe('overlay')
    expect(
      keyframeSubjectOf({
        project,
        selection: { scope: 'text', id: 'title' },
      })?.target.kind
    ).toBe('text')
    expect(
      keyframeSubjectOf({ project, selection: { scope: 'audio', id: 'music' } })
    ).toBeNull()
  })

  test('offers to add inside the item and to remove on a keyframe', () => {
    const keyed = addKeyframe(project, { kind: 'overlay', id: 'o' }, 1_500_000)
    const item =
      keyframeSubjectOf({
        project: keyed,
        selection: { scope: 'overlay', id: 'o' },
      })?.item ?? null
    expect(keyframeStatus(item, 500_000)).toBe('unavailable')
    expect(keyframeStatus(item, 2_500_000)).toBe('add')
    expect(keyframeStatus(item, 1_520_000)).toBe('remove')
    expect(keyframeTimeNear(item, 1_520_000)).toBe(1_500_000)
    expect(keyframeTimeNear(item, 2_500_000)).toBeNull()
  })

  test('the curve needs two keyframes', () => {
    const target = { kind: 'clip', id: 'a' } as const
    const selection = { scope: 'clip', id: 'a' } as const
    const once = addKeyframe(project, target, 0)
    expect(hasKeyframes({ project: once, selection })).toBe(false)
    expect(
      hasKeyframes({ project: addKeyframe(once, target, 1_000_000), selection })
    ).toBe(true)
  })
})
