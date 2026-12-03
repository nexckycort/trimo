import {
  commit,
  createHistory,
  createProject,
  type History,
  type Project,
  redo,
  undo,
} from '@trimo/core'
import { create } from 'zustand'
import { saveProject } from '@/lib/project-storage'
import { ensureProxies } from './proxy-store'

type EditorState = {
  history: History<Project>
  selectedClipId: string | null
  selectedAudioClipId: string | null
  open: (project: Project) => void
  edit: (change: (project: Project) => Project) => void
  undo: () => void
  redo: () => void
  select: (clipId: string | null) => void
  selectAudio: (audioClipId: string | null) => void
}

export const useEditor = create<EditorState>()((set) => ({
  history: createHistory(createProject({ id: '', name: '', now: 0 })),
  selectedClipId: null,
  selectedAudioClipId: null,
  open: (project) =>
    set({
      history: createHistory(project),
      selectedClipId: null,
      selectedAudioClipId: null,
    }),
  edit: (change) =>
    set((state) => {
      const next = change(state.history.present)
      if (next === state.history.present) return state
      return {
        history: commit(state.history, { ...next, updatedAt: Date.now() }),
      }
    }),
  undo: () => set((state) => ({ history: undo(state.history) })),
  redo: () => set((state) => ({ history: redo(state.history) })),
  select: (selectedClipId) =>
    set({ selectedClipId, selectedAudioClipId: null }),
  selectAudio: (selectedAudioClipId) =>
    set({ selectedAudioClipId, selectedClipId: null }),
}))

export const useProject = () => useEditor((state) => state.history.present)

let pendingSave: ReturnType<typeof setTimeout> | undefined

useEditor.subscribe((state, previous) => {
  if (state.history.present === previous.history.present) return
  if (state.history.present.assets !== previous.history.present.assets)
    ensureProxies(Object.values(state.history.present.assets))
  clearTimeout(pendingSave)
  const project = state.history.present
  if (!project.id) return
  pendingSave = setTimeout(() => void saveProject(project), 400)
})
