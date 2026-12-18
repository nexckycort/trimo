import { createStore } from '@tanstack/react-store'
import type { Chapter } from '@trimo/core'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { reportError } from '@/nexo/nexo'
import { loadChapters, saveChapters } from './chapters-storage'

type ChaptersState = {
  projectId: string
  chapters: readonly Chapter[] | null
  draft: Chapter | null
  removing: Chapter | null
  saving: boolean
  readFailed: boolean
}

const initial: ChaptersState = {
  projectId: '',
  chapters: null,
  draft: null,
  removing: null,
  saving: false,
  readFailed: false,
}

export const chaptersStore = createStore(initial)

export const updateChapters = (changes: Partial<ChaptersState>) =>
  chaptersStore.setState((state) => ({ ...state, ...changes }))

export const openChapters = (projectId: string) => {
  const state = chaptersStore.state
  if (state.projectId === projectId && !state.readFailed) return
  updateChapters({ ...initial, projectId })
  void loadChapters(projectId).then(
    (loaded) => {
      if (chaptersStore.state.projectId !== projectId) return
      updateChapters({ chapters: loaded.chapters })
      if (loaded.damaged) toast(strings.chapters.loadError)
    },
    (error: unknown) => {
      reportError(error, { area: 'chapters-load' })
      if (chaptersStore.state.projectId === projectId)
        updateChapters({ readFailed: true })
    }
  )
}

export const commitChapters = (next: readonly Chapter[]) => {
  const state = chaptersStore.state
  if (!state.projectId || !state.chapters || state.saving) return
  if (next === state.chapters) {
    updateChapters({ draft: null })
    return
  }
  updateChapters({ saving: true })
  void saveChapters(state.projectId, next).then(
    () => {
      if (chaptersStore.state.projectId !== state.projectId) return
      updateChapters({ chapters: next, draft: null, saving: false })
    },
    () => {
      if (chaptersStore.state.projectId !== state.projectId) return
      updateChapters({ saving: false })
      toast.error(strings.chapters.saveError)
    }
  )
}
