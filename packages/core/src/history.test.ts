import { describe, expect, test } from 'bun:test'
import { commit, createHistory, HISTORY_LIMIT, redo, undo } from './history.ts'

describe('history', () => {
  test('snapshots protect nested data shared across edits', () => {
    const first = createHistory({ clips: [{ id: 'a' }] })
    const next = commit(first, { clips: [...first.present.clips, { id: 'b' }] })
    expect(Object.isFrozen(first.present.clips)).toBe(true)
    expect(Object.isFrozen(next.present.clips[1])).toBe(true)
    expect(next.present.clips[0]).toBe(first.present.clips[0])
  })

  test('undo and redo walk back and forth', () => {
    const history = commit(commit(createHistory(1), 2), 3)

    expect(undo(history).present).toBe(2)
    expect(undo(undo(history)).present).toBe(1)
    expect(redo(undo(history)).present).toBe(3)
  })

  test('a new commit drops the redo stack', () => {
    const history = commit(undo(commit(createHistory(1), 2)), 5)

    expect(history.future).toEqual([])
    expect(redo(history)).toBe(history)
  })

  test('committing the same value is a no-op', () => {
    const history = createHistory({ a: 1 })

    expect(commit(history, history.present)).toBe(history)
  })

  test('keeps at most HISTORY_LIMIT steps', () => {
    const history = Array.from(
      { length: HISTORY_LIMIT + 10 },
      (_, i) => i + 1
    ).reduce(commit, createHistory(0))

    expect(history.past.length).toBe(HISTORY_LIMIT)
  })
})
