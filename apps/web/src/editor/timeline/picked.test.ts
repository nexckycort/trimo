import { expect, test } from 'bun:test'
import { sceneOf } from './fixtures.test-support'
import {
  copyClips,
  pastedClips,
  selectPastedClips,
  pick,
  selectionTargets,
  clearPicked,
} from './picked'

test('cut only removes clips that can be pasted', () => {
  const scene = sceneOf()
  const clip = { lane: 'clip', id: 'a' } as const
  expect(copyClips(scene, [clip, { lane: 'text', id: 'title' }])).toEqual([
    clip,
  ])
  expect(pastedClips().clips.map((item) => item.id)).toEqual(['a'])
  expect(copyClips(scene, [{ lane: 'text', id: 'a' }])).toEqual([])
})

test('deleting after paste targets the copies alone', () => {
  pick('clip', 'a')
  pick('text', 'title')
  const selection = selectPastedClips(['copy1', 'copy2'])
  expect(selection.id).toBe('copy2')
  expect(
    selectionTargets(selection)
      .map((target) => target.id)
      .sort()
  ).toEqual(['copy1', 'copy2'])
  clearPicked()
})
