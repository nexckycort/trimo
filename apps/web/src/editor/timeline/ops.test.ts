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

  test('split and delete back keeps the piece after the playhead', () => {
    const next = applyTimelineOp(threeClips(), {
      type: 'splitDelete',
      side: 'start',
      atUs: 3_000_000,
      newClipId: 'b2',
    })
    expect(next.clips.map((clip) => clip.id)).toEqual(['a', 'b2', 'c'])
    expect(layoutClips(next.clips)[1]?.startUs).toBe(2_000_000)
  })

  test('split and delete forward keeps the piece before the playhead', () => {
    const next = applyTimelineOp(threeClips(), {
      type: 'splitDelete',
      side: 'end',
      atUs: 3_000_000,
      newClipId: 'b2',
    })
    expect(next.clips.map((clip) => clip.id)).toEqual(['a', 'b', 'c'])
    expect(next.clips[1]?.outUs).toBe(1_000_000)
  })

  test('a split with nothing under the playhead is a no-op', () => {
    const project = threeClips()
    expect(
      applyTimelineOp(project, {
        type: 'splitDelete',
        side: 'start',
        atUs: 9_000_000,
        newClipId: 'b2',
      })
    ).toBe(project)
  })

  test('deleteMany removes every selected item in one step', () => {
    const next = applyTimelineOp(threeClips(), {
      type: 'deleteMany',
      targets: [
        { lane: 'clip', id: 'a' },
        { lane: 'clip', id: 'c' },
        { lane: 'text', id: 'title' },
      ],
    })
    expect(next.clips.map((clip) => clip.id)).toEqual(['b'])
    expect(next.texts).toHaveLength(0)
  })

  test('duplicated clips land right after their sources in one step', () => {
    const project = threeClips()
    const source = project.clips[1]
    const next = applyTimelineOp(project, {
      type: 'duplicate',
      clips: source ? [source] : [],
      newIds: ['b-copy'],
    })
    expect(next.clips.map((clip) => clip.id)).toEqual(['a', 'b', 'c', 'b-copy'])
    const placed = layoutClips(next.clips)
    const copy = placed[3]
    if (!copy || !source) throw new Error('the duplicate is missing')
    expect(copy.startUs).toBe(8_000_000)
    expect(copy.outUs - copy.inUs).toBe(source.outUs - source.inUs)
  })

  test('a duplicate of nothing is a no-op', () => {
    const project = threeClips()
    expect(
      applyTimelineOp(project, { type: 'duplicate', clips: [], newIds: ['x'] })
    ).toBe(project)
  })

  test('deleting a text removes only that text', () => {
    const next = applyTimelineOp(threeClips(), {
      type: 'deleteMany',
      targets: [{ lane: 'text', id: 'title' }],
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
