import {
  commit,
  createHistory,
  createProject,
  type History,
  mediaAssets,
  type Project,
  redo,
  undo,
} from '@trimo/core'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { flushSave, scheduleSave } from '@/lib/save-queue'
import { ensureProxies } from './proxy-store'
import {
  NOTHING_SELECTED,
  type Selection,
  type SelectionIds,
  selectionIds,
  selectionOf,
} from './selection'

type EditorState = SelectionIds & {
  history: History<Project>
  editingText: boolean
  open: (project: Project) => void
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

const CLEARED = { ...NOTHING_SELECTED, editingText: false }

export const useEditor = create<EditorState>()((set) => ({
  history: createHistory(createProject({ id: '', name: '', now: 0 })),
  ...CLEARED,
  open: (project) => set({ history: createHistory(project), ...CLEARED }),
  edit: (change) =>
    set((state) => {
      const next = change(state.history.present)
      if (next === state.history.present) return state
      TrimoEngine.traceBegin('edit')
      return {
        history: commit(state.history, { ...next, updatedAt: Date.now() }),
      }
    }),
  undo: () => {
    TrimoEngine.traceBegin('edit')
    set((state) => ({ history: undo(state.history) }))
  },
  redo: () => {
    TrimoEngine.traceBegin('edit')
    set((state) => ({ history: redo(state.history) }))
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

export const useProject = () => useEditor((state) => state.history.present)

export const currentSelection = (state: EditorState) =>
  selectionOf(state.history.present, state)

useEditor.subscribe((state, previous) => {
  const project = state.history.present
  if (project === previous.history.present) return
  if (project.assets !== previous.history.present.assets)
    ensureProxies(Object.values(mediaAssets(project)))
  const opened =
    state.history.past.length === 0 && state.history.future.length === 0
  if (opened || !project.id) {
    void flushSave()
    return
  }
  scheduleSave(project)
})
