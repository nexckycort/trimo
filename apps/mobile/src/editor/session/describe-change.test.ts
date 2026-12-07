import { describe, expect, test } from 'bun:test'
import {
  addText,
  createProject,
  deleteClip,
  insertClips,
  moveClip,
  setClipTransformAt,
  setClipVolume,
  splitClip,
} from '@trimo/core'
import { describeChange } from './describe-change'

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
})
