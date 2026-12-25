import { describe, expect, test } from 'bun:test'
import {
  fromTimelineSelection,
  isSelectable,
  toTimelineSelection,
} from './selection'
import { threeClips } from './timeline/fixtures.test-support'

describe('selection', () => {
  const project = threeClips()

  test('accepts items that exist in the project', () => {
    expect(isSelectable(project, { scope: 'clip', id: 'b' })).toBe(true)
    expect(isSelectable(project, { scope: 'audio', id: 'music' })).toBe(true)
    expect(isSelectable(project, { scope: 'text', id: 'title' })).toBe(true)
  })

  test('rejects a removed item or a lane it does not belong to', () => {
    expect(isSelectable(project, { scope: 'clip', id: 'gone' })).toBe(false)
    expect(isSelectable(project, { scope: 'audio', id: 'a' })).toBe(false)
  })

  test('has no transition after the last clip', () => {
    expect(isSelectable(project, { scope: 'transition', id: 'b' })).toBe(true)
    expect(isSelectable(project, { scope: 'transition', id: 'c' })).toBe(false)
  })

  test('selects a text block on the timeline through its first text', () => {
    const texts = project.texts.flatMap((text) => [
      { ...text, block: 'b' },
      { ...text, id: 'second', block: 'b' },
    ])
    expect(
      toTimelineSelection(
        { ...project, texts },
        { scope: 'text', id: 'second' }
      )
    ).toEqual({ lane: 'text', id: 'title' })
  })

  test('converts to and from the timeline selection', () => {
    expect(fromTimelineSelection({ lane: 'clip', id: 'a' })).toEqual({
      scope: 'clip',
      id: 'a',
    })
    expect(
      toTimelineSelection(project, { scope: 'audio', id: 'music' })
    ).toEqual({
      lane: 'audio',
      id: 'music',
    })
    expect(
      toTimelineSelection(project, { scope: 'transition', id: 'a' })
    ).toEqual({
      lane: 'transition',
      id: 'a',
    })
    expect(fromTimelineSelection(null)).toBeNull()
  })
})
