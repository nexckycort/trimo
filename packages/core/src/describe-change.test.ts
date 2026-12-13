import { describe, expect, test } from 'bun:test'
import { setClipVolume } from './audio.ts'
import { setClipSpeed } from './clip-timing.ts'
import { moveClipToOverlay } from './clip-to-overlay.ts'
import { describeChange } from './describe-change.ts'
import { setClipTransformAt } from './keyframes.ts'
import { createProject } from './project.ts'
import { addText } from './text.ts'
import {
  deleteClip,
  insertClips,
  moveClip,
  splitClip,
  trimClip,
} from './timeline.ts'

const asset = (id: string) => ({
  id,
  uri: `file:///media/${id}.mp4`,
  kind: 'video' as const,
  durationUs: 4_000_000,
  width: 1920,
  height: 1080,
})

const project = insertClips(
  createProject({ id: 'p1', name: 'Test', now: 0 }),
  [
    { clipId: 'clip-1', asset: asset('a1') },
    { clipId: 'clip-2', asset: asset('a2') },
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
    setClipTransformAt(project, 'clip-1', 0, { rotation: 8 }),
    'clip-1',
    2_000_000,
    { rotation: 20 }
  )

  test('names a speed change that rescales keyframes', () => {
    expect(
      describeChange(keyframed, setClipSpeed(keyframed, 'clip-1', 2))
    ).toBe('speed')
  })

  test('names a start trim that shifts keyframes', () => {
    expect(
      describeChange(keyframed, trimClip(keyframed, 'clip-1', 'start', 500_000))
    ).toBe('trim')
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
