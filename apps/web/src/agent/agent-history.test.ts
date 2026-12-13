import { expect, test } from 'bun:test'
import { setClipSpeed } from '@trimo/core'
import { threeClips } from '@/editor/timeline/fixtures.test-support'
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
