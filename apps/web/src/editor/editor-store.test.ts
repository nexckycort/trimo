import { beforeEach, describe, expect, test } from 'bun:test'
import { setClipSpeed } from '@trimo/core'
import {
  currentSelection,
  edit,
  editorStore,
  liveProject,
  openInEditor,
  previewEdit,
  select,
  undoEdit,
} from './editor-store'
import { NO_SAVED_STEPS } from './session/undo-history'
import { threeClips } from './timeline/fixtures.test-support'

const speedOfA = () =>
  liveProject(editorStore.state).clips.find((clip) => clip.id === 'a')?.speed

describe('editor store', () => {
  beforeEach(() => openInEditor(threeClips(), NO_SAVED_STEPS))

  test('previews a change without adding a history entry', () => {
    previewEdit((project) => setClipSpeed(project, 'a', 2))
    expect(speedOfA()).toBe(2)
    expect(editorStore.state.history.past).toHaveLength(0)
  })

  test('commits a dragged value as one entry and drops the draft', () => {
    previewEdit((project) => setClipSpeed(project, 'a', 1.5))
    previewEdit((project) => setClipSpeed(project, 'a', 2))
    edit((project) => setClipSpeed(project, 'a', 2))
    expect(editorStore.state.draft).toBeNull()
    expect(editorStore.state.history.past).toHaveLength(1)
    expect(speedOfA()).toBe(2)
  })

  test('drops the draft when the drag ends where it started', () => {
    previewEdit((project) => setClipSpeed(project, 'a', 2))
    edit((project) => setClipSpeed(project, 'a', 1))
    expect(editorStore.state.draft).toBeNull()
    expect(editorStore.state.history.past).toHaveLength(0)
  })

  test('keeps the selection through undo while the item exists', () => {
    select({ scope: 'clip', id: 'a' })
    edit((project) => setClipSpeed(project, 'a', 2))
    undoEdit()
    expect(speedOfA()).toBe(1)
    expect(currentSelection(editorStore.state)).toEqual({
      scope: 'clip',
      id: 'a',
    })
  })

  test('ignores a selection whose item is gone', () => {
    select({ scope: 'clip', id: 'gone' })
    expect(currentSelection(editorStore.state)).toBeNull()
  })
})
