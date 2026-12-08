import { describe, expect, test } from 'bun:test'
import { commit, createHistory, layoutClips, undo } from '@trimo/core'
import { threeClips } from './fixtures.test-support'
import { applyTimelineOp } from './ops'

describe('applyTimelineOp', () => {
  test('a reorder moves the clip and keeps the track magnetic', () => {
    const next = applyTimelineOp(threeClips(), {
      type: 'reorder',
      id: 'a',
      toIndex: 2,
    })
    expect(next.clips.map((clip) => clip.id)).toEqual(['b', 'c', 'a'])
    expect(layoutClips(next.clips)[0]?.startUs).toBe(0)
  })

  test('a split at the playhead cuts the clip under it in two', () => {
    const next = applyTimelineOp(threeClips(), {
      type: 'split',
      atUs: 3_000_000,
      newClipId: 'b2',
    })
    expect(next.clips.map((clip) => clip.id)).toEqual(['a', 'b', 'b2', 'c'])
  })

  test('deleting a text removes only that text', () => {
    const next = applyTimelineOp(threeClips(), {
      type: 'delete',
      lane: 'text',
      id: 'title',
    })
    expect(next.texts).toHaveLength(0)
    expect(next.clips).toHaveLength(3)
  })

  test('a trim on the audio lane goes through the audio operation', () => {
    const next = applyTimelineOp(threeClips(), {
      type: 'trim',
      lane: 'audio',
      id: 'music',
      edge: 'end',
      deltaUs: -1_000_000,
    })
    expect(next.audioClips[0]?.outUs).toBe(5_000_000)
  })

  test('an audio move carries the clip to the dropped track', () => {
    const next = applyTimelineOp(threeClips(), {
      type: 'move',
      lane: 'audio',
      id: 'music',
      startUs: 2_000_000,
      track: 1,
    })
    expect(next.audioClips[0]).toMatchObject({ startUs: 2_000_000, track: 1 })
  })

  test('one gesture is one history entry, and undo restores it', () => {
    const project = threeClips()
    const history = commit(
      createHistory(project),
      applyTimelineOp(project, {
        type: 'move',
        lane: 'text',
        id: 'title',
        startUs: 0,
        track: 0,
      })
    )
    expect(history.past).toHaveLength(1)
    expect(undo(history).present).toBe(project)
  })

  test('an operation that changes nothing returns the same project', () => {
    const project = threeClips()
    expect(
      applyTimelineOp(project, { type: 'split', atUs: 10_000, newClipId: 'x' })
    ).toBe(project)
  })
})
