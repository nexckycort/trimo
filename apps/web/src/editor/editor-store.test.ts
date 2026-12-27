import { beforeEach, describe, expect, test } from 'bun:test'
import { HISTORY_LIMIT, encodeProject, setClipSpeed } from '@trimo/core'
import { NO_SAVED_STEPS } from '@trimo/core/undo-history'
import {
  canRevertAgentBatch,
  cancelPreview,
  editAsAgent,
  revertAgentBatch,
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

  test('reverts the latest agent batch as an undo step', () => {
    const batch = editAsAgent((project) => setClipSpeed(project, 'a', 2), 1)
    expect(batch?.touchedIds).toEqual(['a'])
    expect(editorStore.state.agentTouchedIds).toEqual(['a'])
    expect(revertAgentBatch(batch!.id).allowed).toBe(true)
    expect(speedOfA()).toBe(1)
  })

  test('blocks reverting once a later edit touches the same clip', () => {
    const batch = editAsAgent((project) => setClipSpeed(project, 'a', 2), 1)!
    edit((project) => setClipSpeed(project, 'a', 3))
    expect(editorStore.state.agentTouchedIds).toEqual([])
    expect(canRevertAgentBatch(batch).allowed).toBe(false)
  })

  test('reverts an older batch when later edits touch other clips', () => {
    const batch = editAsAgent((project) => setClipSpeed(project, 'a', 2), 1)!
    edit((project) => setClipSpeed(project, 'b', 2))
    expect(canRevertAgentBatch(batch).allowed).toBe(true)
    revertAgentBatch(batch.id)
    expect(speedOfA()).toBe(1)
    expect(editorStore.state.history.present.clips[1]?.speed).toBe(2)
  })

  test('blocks a revert after a conflicting edit leaves the change log', () => {
    const batch = editAsAgent((project) => setClipSpeed(project, 'a', 2), 1)!
    edit((project) => setClipSpeed(project, 'a', 3))
    for (let i = 0; i < 100; i++)
      edit((project) => setClipSpeed(project, 'b', 2 + (i % 2)))
    expect(revertAgentBatch(batch.id).allowed).toBe(false)
    expect(speedOfA()).toBe(3)
  })

  test('drops older saved steps only when their connecting snapshot expires', () => {
    const past = [encodeProject(threeClips())]
    openInEditor(setClipSpeed(threeClips(), 'a', 2), { past, future: [] })
    for (let i = 0; i < HISTORY_LIMIT; i++)
      edit((project) => setClipSpeed(project, 'b', 2 + (i % 2)))
    expect(editorStore.state.savedSteps.past).toEqual(past)
    edit((project) => setClipSpeed(project, 'a', 3))
    expect(editorStore.state.savedSteps.past).toHaveLength(0)
  })
})
