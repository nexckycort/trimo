import { createStore, useSelector } from '@tanstack/react-store'
import {
  commit,
  createHistory,
  createProject,
  type History,
  type Project,
} from '@trimo/core'
import {
  NO_SAVED_STEPS,
  redoStep,
  type SavedSteps,
  undoStep,
} from './session/undo-history'

export type EditorState = {
  history: History<Project>
  savedSteps: SavedSteps
}

export const editorStore = createStore<EditorState>({
  history: createHistory(createProject({ id: '', name: '', now: 0 })),
  savedSteps: NO_SAVED_STEPS,
})

export const openInEditor = (project: Project, savedSteps: SavedSteps) =>
  editorStore.setState(() => ({ history: createHistory(project), savedSteps }))

export const edit = (change: (project: Project) => Project) =>
  editorStore.setState((state) => {
    const next = change(state.history.present)
    if (next === state.history.present) return state
    return {
      history: commit(state.history, { ...next, updatedAt: Date.now() }),
      savedSteps:
        state.savedSteps.future.length === 0
          ? state.savedSteps
          : { ...state.savedSteps, future: [] },
    }
  })

export const undoEdit = () => editorStore.setState(undoStep)

export const redoEdit = () => editorStore.setState(redoStep)

export const canUndo = (state: EditorState) =>
  state.history.past.length > 0 || state.savedSteps.past.length > 0

export const canRedo = (state: EditorState) =>
  state.history.future.length > 0 || state.savedSteps.future.length > 0

export const useProject = () =>
  useSelector(editorStore, (state) => state.history.present)
