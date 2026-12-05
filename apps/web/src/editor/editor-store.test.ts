import { beforeEach, describe, expect, test } from 'bun:test'
import { setClipSpeed } from '@trimo/core'
import {
  cancelPreview,
  commitPreview,
  currentSelection,
  edit,
  editorStore,
  liveProject,
  openInEditor,
  previewEdit,
  redoEdit,
  select,
  startPreview,
  undoEdit,
} from './editor-store'
import { NO_SAVED_STEPS } from './session/undo-history'
import { threeClips } from './timeline/fixtures.test-support'

const speedOfA = () =>
  liveProject(editorStore.state).clips.find((clip) => clip.id === 'a')?.speed

describe('editor store', () => {
  beforeEach(() => openInEditor(threeClips(), NO_SAVED_STEPS))

  test('previews a change without adding a history entry', () => {
    startPreview()
    previewEdit((project) => setClipSpeed(project, 'a', 2))
    expect(speedOfA()).toBe(2)
    expect(editorStore.state.history.past).toHaveLength(0)
  })

  test('commits a dragged value as one entry and drops the draft', () => {
    startPreview()
    previewEdit((project) => setClipSpeed(project, 'a', 1.5))
    previewEdit((project) => setClipSpeed(project, 'a', 2))
    commitPreview()
    expect(editorStore.state.draft).toBeNull()
    expect(editorStore.state.history.past).toHaveLength(1)
    expect(speedOfA()).toBe(2)
  })

  test('drops the draft when the drag ends where it started', () => {
    startPreview()
    previewEdit((project) => setClipSpeed(project, 'a', 2))
    previewEdit((project) => setClipSpeed(project, 'a', 1))
    commitPreview()
    expect(editorStore.state.draft).toBeNull()
    expect(editorStore.state.history.past).toHaveLength(0)
  })

  test('ignores pointer events after a gesture is canceled', () => {
    startPreview()
    previewEdit((project) => setClipSpeed(project, 'a', 2))
    cancelPreview()
    previewEdit((project) => setClipSpeed(project, 'a', 3))
    commitPreview()
    expect(speedOfA()).toBe(1)
    expect(editorStore.state.draft).toBeNull()
    expect(editorStore.state.history.past).toHaveLength(0)
  })

  test('undo and redo cancel any in-flight gesture', () => {
    edit((project) => setClipSpeed(project, 'a', 2))
    startPreview()
    previewEdit((project) => setClipSpeed(project, 'a', 3))
    undoEdit()
    commitPreview()
    expect(speedOfA()).toBe(1)
    startPreview()
    previewEdit((project) => setClipSpeed(project, 'a', 3))
    redoEdit()
    commitPreview()
    expect(speedOfA()).toBe(2)
    expect(editorStore.state.draft).toBeNull()
    expect(editorStore.state.history.past).toHaveLength(1)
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
