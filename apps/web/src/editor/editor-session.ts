import type { Project } from '@trimo/core'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import {
  loadProject,
  markOpened,
  readHistory,
  saveProject,
  writeHistory,
} from '@/projects/project-storage'
import { flushIndex } from '@/projects/projects-store'
import { createSaveQueue } from '@/storage/save-queue'
import { editorStore, openInEditor } from './editor-store'
import { decodeHistory, encodeHistory } from './session/undo-history'

export type OpenResult = 'Ok' | 'Missing' | 'Corrupt' | 'FromNewerVersion'

export const openProject = async (id: string): Promise<OpenResult> => {
  await flushEditor()
  const loaded = await loadProject(id)
  if (loaded._tag !== 'Ok') return loaded._tag
  openInEditor(
    loaded.project,
    decodeHistory(await readHistory(id), loaded.project)
  )
  written.history = editorStore.state.history
  void markOpened(id, Date.now())
  return 'Ok'
}

export const flushEditor = async () => {
  await projectSaves.flush()
  const state = editorStore.state
  if (state.history === written.history || !state.history.present.id) return
  written.history = state.history
  await Promise.all([
    writeHistory(state.history.present.id, encodeHistory(state)),
    flushIndex(),
  ])
}

const projectSaves = createSaveQueue(
  (project: Project) =>
    saveProject(project).catch(() => {
      toast.error(strings.webProjects.saveFailed, { id: 'save-failed' })
    }),
  { delayMs: 400, maxWaitMs: 2000 }
)

const written = { history: editorStore.state.history }
const seen = { history: editorStore.state.history }

editorStore.subscribe((state) => {
  const previous = seen.history
  seen.history = state.history
  const project = state.history.present
  if (project === previous.present) return
  const opened =
    state.history.past.length === 0 && state.history.future.length === 0
  if (opened || !project.id) return
  projectSaves.schedule(project)
})

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void flushEditor()
})
