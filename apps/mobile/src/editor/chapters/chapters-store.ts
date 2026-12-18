import type { Chapter } from '@trimo/core'
import { create } from 'zustand'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { loadChapters, saveChapters } from '@/lib/chapters-storage'
import { reportError } from '@/lib/nexo'

export const useChapters = create<{
  projectId: string | null
  chapters: readonly Chapter[] | null
  draft: Chapter | null
  removing: Chapter | null
  saving: boolean
  readFailed: boolean
}>()(() => ({
  projectId: null,
  chapters: null,
  draft: null,
  removing: null,
  saving: false,
  readFailed: false,
}))

export const resetChapters = () =>
  useChapters.setState(useChapters.getInitialState())

export const openChapters = (projectId: string) => {
  const state = useChapters.getState()
  if (state.projectId === projectId && !state.readFailed) return
  useChapters.setState({ ...useChapters.getInitialState(), projectId })
  void loadChapters(projectId).then(
    (loaded) => {
      if (useChapters.getState().projectId !== projectId) return
      useChapters.setState({ chapters: loaded.chapters })
      if (loaded.damaged) toast(strings.chapters.loadError)
    },
    (error: unknown) => {
      reportError(error, { area: 'chapters-load' })
      if (useChapters.getState().projectId === projectId)
        useChapters.setState({ readFailed: true })
    }
  )
}

export const commitChapters = (next: readonly Chapter[]) => {
  const state = useChapters.getState()
  if (!state.projectId || !state.chapters || state.saving) return
  if (next === state.chapters) {
    useChapters.setState({ draft: null })
    return
  }
  useChapters.setState({ saving: true })
  void saveChapters(state.projectId, next).then(
    () => {
      if (useChapters.getState().projectId !== state.projectId) return
      useChapters.setState({ chapters: next, draft: null, saving: false })
    },
    () => {
      if (useChapters.getState().projectId !== state.projectId) return
      useChapters.setState({ saving: false })
      toast(strings.chapters.saveError)
    }
  )
}
