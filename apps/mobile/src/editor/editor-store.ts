import {
  commit,
  createHistory,
  createProject,
  type History,
  mediaAssets,
  type Project,
  soundOnlyAssetIds,
} from '@trimo/core'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { flushSave, scheduleSave } from '@/lib/save-queue'
import { afterPreviewSync } from './preview-sync-store'
import { ensureProxies } from './proxy-store'
import {
  NOTHING_SELECTED,
  type Selection,
  type SelectionIds,
  selectionIds,
  selectionOf,
} from './selection'
import {
  NO_SAVED_STEPS,
  redoStep,
  type SavedSteps,
  undoStep,
} from './session/undo-history'
import { ensureStabilization } from './stabilize/stabilize-store'

type EditorState = SelectionIds & {
  history: History<Project>
  draft: Project | null
  savedSteps: SavedSteps
  editingText: boolean
  open: (project: Project, savedSteps: SavedSteps) => void
  edit: (change: (project: Project) => Project) => void
  undo: () => void
  redo: () => void
  select: (clipId: string | null) => void
  selectAudio: (audioClipId: string | null) => void
  selectText: (textId: string | null) => void
  selectOverlay: (overlayId: string | null) => void
  selectFilter: (filterId: string | null) => void
  setSelection: (selection: Selection | null) => void
  setEditingText: (editing: boolean) => void
}

const CLEARED = { ...NOTHING_SELECTED, editingText: false, draft: null }

export const useEditor = create<EditorState>()((set) => ({
  history: createHistory(createProject({ id: '', name: '', now: 0 })),
  savedSteps: NO_SAVED_STEPS,
  ...CLEARED,
  open: (project, savedSteps) =>
    set({ history: createHistory(project), savedSteps, ...CLEARED }),
  edit: (change) => {
    dropPreview()
    set((state) => {
      const next = change(state.history.present)
      if (next === state.history.present)
        return state.draft ? { draft: null } : state
      TrimoEngine.traceBegin('edit')
      return {
        history: commit(state.history, { ...next, updatedAt: Date.now() }),
        draft: null,
        savedSteps:
          state.savedSteps.future.length === 0
            ? state.savedSteps
            : { ...state.savedSteps, future: [] },
      }
    })
  },
  undo: () => {
    dropPreview()
    TrimoEngine.traceBegin('edit')
    set((state) => ({ ...undoStep(state), draft: null }))
  },
  redo: () => {
    dropPreview()
    TrimoEngine.traceBegin('edit')
    set((state) => ({ ...redoStep(state), draft: null }))
  },
  select: (selectedClipId) => set({ ...CLEARED, selectedClipId }),
  selectAudio: (selectedAudioClipId) =>
    set({ ...CLEARED, selectedAudioClipId }),
  selectText: (selectedTextId) => set({ ...CLEARED, selectedTextId }),
  selectOverlay: (selectedOverlayId) => set({ ...CLEARED, selectedOverlayId }),
  selectFilter: (selectedFilterId) => set({ ...CLEARED, selectedFilterId }),
  setSelection: (selection) =>
    set({ ...selectionIds(selection), editingText: false }),
  setEditingText: (editingText) => set({ editingText }),
}))

export const annotate = (change: (project: Project) => Project) =>
  useEditor.setState((state) => ({
    history: {
      past: state.history.past.map(change),
      present: change(state.history.present),
      future: state.history.future.map(change),
    },
    draft: state.draft && change(state.draft),
  }))

export const canUndo = (state: EditorState) =>
  state.history.past.length > 0 || state.savedSteps.past.length > 0

export const canRedo = (state: EditorState) =>
  state.history.future.length > 0 || state.savedSteps.future.length > 0

export const useProject = () => useEditor((state) => state.history.present)

export const useShownProject = () =>
  useEditor((state) => state.draft ?? state.history.present)

let pendingPreview: ((project: Project) => Project) | null = null
let stopWaiting: (() => void) | null = null

export const previewEdit = (change: (project: Project) => Project) => {
  pendingPreview = change
  if (!stopWaiting) showPendingPreview()
}

export const cancelPreview = () => {
  dropPreview()
  if (useEditor.getState().draft) useEditor.setState({ draft: null })
}

const showPendingPreview = () => {
  const change = pendingPreview
  pendingPreview = null
  if (!change) {
    stopWaiting = null
    return
  }
  stopWaiting = afterPreviewSync(showPendingPreview)
  useEditor.setState((state) => ({ draft: change(state.history.present) }))
}

const dropPreview = () => {
  pendingPreview = null
  stopWaiting?.()
  stopWaiting = null
}

export const currentSelection = (state: EditorState) =>
  selectionOf(state.history.present, state)

useEditor.subscribe((state, previous) => {
  const project = state.history.present
  if (project === previous.history.present) return
  if (project.assets !== previous.history.present.assets)
    ensurePictureProxies(project)
  if (project.clips !== previous.history.present.clips)
    ensureStabilization(project)
  const opened =
    state.history.past.length === 0 && state.history.future.length === 0
  if (opened || !project.id) {
    void flushSave()
    return
  }
  scheduleSave(project)
})

const ensurePictureProxies = (project: Project) => {
  const soundOnly = soundOnlyAssetIds(project)
  ensureProxies(
    Object.values(mediaAssets(project)).filter(
      (asset) => !soundOnly.has(asset.id)
    )
  )
}
