import { describe, expect, test } from 'bun:test'
import { addText, createProject, insertClips } from '@trimo/core'
import {
  NOTHING_SELECTED,
  type SelectionIds,
  selectionIds,
  selectionOf,
} from './selection'

const project = addText(
  insertClips(
    createProject({ id: 'p1', name: 'Test', now: 0 }),
    [
      {
        clipId: 'clip-1',
        asset: {
          id: 'a1',
          uri: 'file:///media/a1.mp4',
          kind: 'video',
          durationUs: 5_000_000,
          width: 1920,
          height: 1080,
        },
      },
    ],
    0
  ),
  'text-1',
  0,
  'Hello'
)

const ids = (overrides: Partial<SelectionIds>) => ({
  ...NOTHING_SELECTED,
  ...overrides,
})

describe('selectionOf', () => {
  test('is null when nothing is selected', () => {
    expect(selectionOf(project, NOTHING_SELECTED)).toBeNull()
  })

  test('names the scope and id of the selected item', () => {
    expect(selectionOf(project, ids({ selectedClipId: 'clip-1' }))).toEqual({
      scope: 'clip',
      id: 'clip-1',
    })
    expect(selectionOf(project, ids({ selectedTextId: 'text-1' }))).toEqual({
      scope: 'text',
      id: 'text-1',
    })
  })

  test('ignores an id whose item is no longer in the project', () => {
    expect(selectionOf(project, ids({ selectedClipId: 'gone' }))).toBeNull()
    expect(selectionOf(project, ids({ selectedOverlayId: 'gone' }))).toBeNull()
  })
})

describe('selectionIds', () => {
  test('sets only the id of the selected scope', () => {
    expect(selectionIds({ scope: 'audio', id: 'music' })).toEqual(
      ids({ selectedAudioClipId: 'music' })
    )
  })

  test('clears every id for no selection', () => {
    expect(selectionIds(null)).toEqual(NOTHING_SELECTED)
  })
})
