import { createStore, useSelector } from '@tanstack/react-store'
import {
  commit,
  createHistory,
  createProject,
  type History,
  type Project,
} from '@trimo/core'
import { isSelectable, type Selection } from './selection'
import {
  NO_SAVED_STEPS,
  redoStep,
  type SavedSteps,
  undoStep,
} from './session/undo-history'

export type EditorState = {
  history: History<Project>
  savedSteps: SavedSteps
  selection: Selection | null
  draft: Project | null
}

export const editorStore = createStore<EditorState>({
  history: createHistory(createProject({ id: '', name: '', now: 0 })),
  savedSteps: NO_SAVED_STEPS,
  selection: null,
  draft: null,
})

export const openInEditor = (project: Project, savedSteps: SavedSteps) =>
  editorStore.setState(() => ({
    history: createHistory(project),
    savedSteps,
    selection: null,
    draft: null,
  }))

export const edit = (change: (project: Project) => Project) =>
  editorStore.setState((state) => {
    const next = change(state.history.present)
    if (next === state.history.present)
      return state.draft ? { ...state, draft: null } : state
    return {
      ...state,
      draft: null,
      history: commit(state.history, { ...next, updatedAt: Date.now() }),
      savedSteps:
        state.savedSteps.future.length === 0
          ? state.savedSteps
          : { ...state.savedSteps, future: [] },
    }
  })

export const startPreview = () =>
  editorStore.setState((state) => ({ ...state, draft: state.history.present }))

export const previewEdit = (change: (project: Project) => Project) =>
  editorStore.setState((state) => {
    if (!state.draft) return state
    const draft = change(state.history.present)
    return draft === state.draft ? state : { ...state, draft }
  })

export const commitPreview = () => {
  const draft = editorStore.state.draft
  if (draft) edit(() => draft)
}

export const cancelPreview = () =>
  editorStore.setState((state) =>
    state.draft ? { ...state, draft: null } : state
  )

export const select = (selection: Selection | null) =>
  editorStore.setState((state) =>
    state.selection?.scope === selection?.scope &&
    state.selection?.id === selection?.id
      ? state
      : { ...state, selection, draft: null }
  )

export const undoEdit = () =>
  editorStore.setState((state) => ({
    ...state,
    ...undoStep(state),
    draft: null,
  }))

export const redoEdit = () =>
  editorStore.setState((state) => ({
    ...state,
    ...redoStep(state),
    draft: null,
  }))

export const canUndo = (state: EditorState) =>
  state.history.past.length > 0 || state.savedSteps.past.length > 0

export const canRedo = (state: EditorState) =>
  state.history.future.length > 0 || state.savedSteps.future.length > 0

export const currentSelection = (state: EditorState) =>
  state.selection && isSelectable(state.history.present, state.selection)
    ? state.selection
    : null

export const liveProject = (state: EditorState) =>
  state.draft ?? state.history.present

export const useProject = () =>
  useSelector(editorStore, (state) => state.history.present)

export const useLiveProject = () => useSelector(editorStore, liveProject)

export const useSelection = () => useSelector(editorStore, currentSelection)
