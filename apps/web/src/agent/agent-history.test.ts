import { expect, test } from 'bun:test'
import { insertClips, moveClip, setClipSpeed } from '@trimo/core'
import { threeClips, video } from '@/editor/timeline/fixtures.test-support'
import { changedEntities, restoreEntities, touchedIds } from './agent-history'

const clipSpeed = (project: ReturnType<typeof threeClips>, id: string) =>
  project.clips.find((clip) => clip.id === id)?.speed

test('tracks changed clips and restores only those entities', () => {
  const before = threeClips()
  const after = setClipSpeed(before, 'a', 2)
  const current = setClipSpeed(setClipSpeed(after, 'a', 3), 'b', 4)
  const entities = changedEntities(before, after)
  expect(touchedIds(entities)).toEqual(['a'])
  const restored = restoreEntities(before, current, entities)
  expect(clipSpeed(restored, 'a')).toBe(clipSpeed(before, 'a'))
  expect(clipSpeed(restored, 'b')).toBe(4)
})

test('reverts a move after an unrelated change and preserves a later insertion', () => {
  const before = threeClips()
  const after = moveClip(before, 'b', 0)
  const current = insertClips(
    setClipSpeed(after, 'c', 2),
    [{ clipId: 'x', asset: video('x', 1_000_000) }],
    0
  )
  const entities = changedEntities(before, after)
  expect(touchedIds(entities)).toEqual(['a', 'b'])
  const restored = restoreEntities(before, current, entities)
  expect(restored.clips.map((clip) => clip.id)).toEqual(['x', 'a', 'b', 'c'])
  expect(clipSpeed(restored, 'c')).toBe(2)
})

test('reverting a speed edit leaves a later insertion at the front', () => {
  const before = threeClips()
  const after = setClipSpeed(before, 'b', 2)
  const current = insertClips(
    after,
    [{ clipId: 'x', asset: video('x', 1_000_000) }],
    0
  )
  expect(touchedIds(changedEntities(after, current))).toEqual(['x'])
  const restored = restoreEntities(
    before,
    current,
    changedEntities(before, after)
  )
  expect(restored.clips).toEqual([
    ...current.clips.slice(0, 1),
    ...before.clips,
  ])
})

test('restores missing clips beside surviving neighbors after an insertion', () => {
  const before = threeClips()
  const after = {
    ...before,
    clips: before.clips.filter((clip) => clip.id !== 'b'),
  }
  const current = insertClips(
    after,
    [{ clipId: 'x', asset: video('x', 1_000_000) }],
    0
  )
  const restored = restoreEntities(
    before,
    current,
    changedEntities(before, after)
  )
  expect(restored.clips).toEqual([
    ...current.clips.slice(0, 1),
    ...before.clips,
  ])
})

test('tracks a clip crossed by others even if its final index is unchanged', () => {
  const before = threeClips()
  const after = { ...before, clips: before.clips.toReversed() }
  expect(touchedIds(changedEntities(before, after))).toEqual(['a', 'b', 'c'])
})
