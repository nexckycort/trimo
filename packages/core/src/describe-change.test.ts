import { describe, expect, test } from 'bun:test'
import { setClipVolume } from './audio.ts'
import { setClipSpeed } from './clip-timing.ts'
import { moveClipToOverlay } from './clip-to-overlay.ts'
import { describeChange } from './describe-change.ts'
import { videoAsset } from './fixtures.test-support.ts'
import { addKeyframe, setClipTransformAt } from './keyframes.ts'
import { createProject } from './project.ts'
import { addText } from './text.ts'
import {
  deleteClip,
  insertClips,
  moveClip,
  splitClip,
  trimClip,
} from './timeline.ts'

const project = insertClips(
  createProject({ id: 'p1', name: 'Test', now: 0 }),
  [
    { clipId: 'clip-1', asset: videoAsset('a1', 4_000_000) },
    { clipId: 'clip-2', asset: videoAsset('a2', 4_000_000) },
  ],
  0
)

describe('describeChange', () => {
  test('names a split', () => {
    expect(
      describeChange(project, splitClip(project, 1_000_000, 'clip-3'))
    ).toBe('split')
  })

  test('names a deleted clip', () => {
    expect(describeChange(project, deleteClip(project, 'clip-2'))).toBe(
      'delete'
    )
  })

  test('names an added text', () => {
    expect(describeChange(project, addText(project, 'text-1', 0, 'Hola'))).toBe(
      'add'
    )
  })

  test('names a reordered clip', () => {
    expect(describeChange(project, moveClip(project, 'clip-2', 0))).toBe('move')
  })

  test('names a transform', () => {
    expect(
      describeChange(
        project,
        setClipTransformAt(project, 'clip-1', 0, { rotation: 8 })
      )
    ).toBe('transform')
  })

  test('names a volume change', () => {
    expect(describeChange(project, setClipVolume(project, 'clip-1', 0.5))).toBe(
      'volume'
    )
  })

  const keyframed = setClipTransformAt(
    addKeyframe(project, { kind: 'clip', id: 'clip-1' }, 0),
    'clip-1',
    2_000_000,
    { rotation: 20 }
  )

  test('names a speed change that rescales keyframes', () => {
    const sped = setClipSpeed(keyframed, 'clip-1', 2)
    expect(sped.clips[0]?.keyframes.map((key) => key.offsetUs)).toEqual([
      0, 1_000_000,
    ])
    expect(describeChange(keyframed, sped)).toBe('speed')
  })

  test('names a start trim that shifts keyframes', () => {
    const trimmed = trimClip(keyframed, 'clip-1', 'start', 500_000)
    expect(trimmed.clips[0]?.keyframes.map((key) => key.offsetUs)).toEqual([
      -500_000, 1_500_000,
    ])
    expect(describeChange(keyframed, trimmed)).toBe('trim')
  })

  test('names a clip moved to an overlay', () => {
    expect(
      describeChange(project, moveClipToOverlay(project, 'clip-2', 'overlay-1'))
    ).toBe('move')
  })

  test('names a replaced item with no changed fields an edit', () => {
    const copy = {
      ...project,
      clips: project.clips.map((clip, index) =>
        index === 0 ? { ...clip } : clip
      ),
    }
    expect(describeChange(project, copy)).toBe('edit')
  })
})
