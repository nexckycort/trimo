import { mediaAssets, type Project } from '@trimo/core'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { ensureMedia } from '@/media/media-store'
import { holdProject } from '@/projects/project-lock'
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

export type OpenResult =
  | 'Ok'
  | 'Missing'
  | 'Corrupt'
  | 'FromNewerVersion'
  | 'OpenElsewhere'

export const openProject = async (id: string): Promise<OpenResult> => {
  await closeProject()
  const release = await holdProject(id)
  if (!release) return 'OpenElsewhere'
  const loaded = await loadProject(id)
  if (loaded._tag !== 'Ok') {
    release()
    return loaded._tag
  }
  held.release = release
  openInEditor(
    loaded.project,
    decodeHistory(await readHistory(id), loaded.project)
  )
  written.history = editorStore.state.history
  void markOpened(id, Date.now())
  return 'Ok'
}

export const closeProject = async () => {
  await flushEditor()
  held.release?.()
  held.release = null
}

const flushEditor = async () => {
  await projectSaves.flush()
  const state = editorStore.state
  if (state.history === written.history || !state.history.present.id) return
  written.history = state.history
  await Promise.all([
    writeHistory(state.history.present.id, encodeHistory(state)).catch(
      () => undefined
    ),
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

const held: { release: (() => void) | null } = { release: null }
const written = { history: editorStore.state.history }
const seen = { history: editorStore.state.history }

editorStore.subscribe((state) => {
  const previous = seen.history
  seen.history = state.history
  const project = state.history.present
  if (project === previous.present) return
  if (project.assets !== previous.present.assets)
    ensureMedia(Object.values(mediaAssets(project)))
  const opened =
    state.history.past.length === 0 && state.history.future.length === 0
  if (opened || !project.id) return
  projectSaves.schedule(project)
})

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void flushEditor()
})
