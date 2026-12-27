import {
  matteAssetIds,
  projectEndUs,
  type Project,
  soundOnlyAssetIds,
} from '@trimo/core'
import { decodeHistory, encodeHistory } from '@trimo/core/undo-history'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { ensureMedia } from '@/media/media-store'
import { reportError } from '@/nexo/nexo'
import { holdProject, waitForProjectCleanup } from '@/projects/project-lock'
import {
  loadProject,
  markOpened,
  readHistory,
  readSession,
  saveProject,
  writeHistory,
  writeSession,
} from '@/projects/project-storage'
import { flushIndex } from '@/projects/projects-store'
import { createSaveQueue } from '@/storage/save-queue'
import {
  currentSelection,
  editorStore,
  openInEditor,
  select,
} from './editor-store'
import { onSettle, restorePlayhead } from './playback'
import { restoreUi } from './session/restore-ui'
import {
  decodeViewSession,
  encodeViewSession,
  NO_VIEW_SESSION,
  type ViewSession,
} from './session/view-session'
import { ensureStabilization } from './stabilize/stabilize-store'
import type { ViewState } from './timeline/protocol'
import { TOOLS } from './tools/registry'
import { toolStore } from './tools/tool-store'

export type OpenResult =
  | 'Ok'
  | 'Missing'
  | 'Corrupt'
  | 'FromNewerVersion'
  | 'OpenElsewhere'

export const openProject = async (id: string): Promise<OpenResult> => {
  await closeProject()
  await waitForProjectCleanup(id)?.catch(() => undefined)
  const release = await holdProject(id)
  if (!release) return 'OpenElsewhere'
  const [loaded, savedSession] = await Promise.all([
    loadProject(id),
    readSession(id).catch(() => null),
  ]).catch((error: unknown) => {
    release()
    throw error
  })
  if (loaded._tag === 'Corrupt' || loaded._tag === 'FromNewerVersion')
    reportError(new Error(`Project ${loaded._tag}`), { area: 'project-load' })
  if (loaded._tag !== 'Ok') {
    release()
    return loaded._tag
  }
  held.release = release
  openInEditor(
    loaded.project,
    decodeHistory(await readHistory(id).catch(() => null), loaded.project)
  )
  written.history = editorStore.state.history
  const saved = decodeViewSession(savedSession)
  const ui = restoreUi(saved, loaded.project, TOOLS)
  select(ui.selection)
  toolStore.setState(() => ({ menu: ui.menu, panelId: ui.panelId }))
  session.id = id
  session.current = { ...saved, ...ui }
  restorePlayhead(
    Math.min(
      session.current.playheadUs,
      projectEndUs(editorStore.state.history.present)
    )
  )
  void markOpened(id, Date.now())
  return 'Ok'
}

export const closeProject = async () => {
  await flushEditor()
  session.id = ''
  held.release?.()
  held.release = null
}

export const initialView = () => session.current.view

export const rememberView = (view: ViewState) =>
  remember({ ...session.current, view })

export const holdSaves = (active: boolean) => projectSaves.hold(active)

const remember = (next: ViewSession) => {
  session.current = next
  if (session.id) sessionSaves.schedule({ id: session.id, session: next })
}

const rememberUi = (state: typeof editorStore.state) => {
  const selection = currentSelection(state)
  const saved = session.current.selection
  if (selection?.scope === saved?.scope && selection?.id === saved?.id) return
  remember({ ...session.current, selection })
}

const flushEditor = async () => {
  await Promise.all([projectSaves.flush(), sessionSaves.flush()])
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
    saveProject(project).catch((error: unknown) => {
      reportError(error, { area: 'project-save' })
      toast.error(strings.webProjects.saveFailed, { id: 'save-failed' })
    }),
  { delayMs: 400, maxWaitMs: 2000 }
)

const sessionSaves = createSaveQueue(
  (saved: { id: string; session: ViewSession }) =>
    writeSession(saved.id, encodeViewSession(saved.session)).catch(
      () => undefined
    ),
  { delayMs: 300, maxWaitMs: 1000 }
)

const session = { id: '', current: NO_VIEW_SESSION }

const held: { release: (() => void) | null } = { release: null }
const written = { history: editorStore.state.history }
const seen = {
  history: editorStore.state.history,
  selection: editorStore.state.selection,
}

editorStore.subscribe((state) => {
  const previous = seen.history
  const selected = seen.selection
  seen.history = state.history
  seen.selection = state.selection
  const project = state.history.present
  if (project !== previous.present || state.selection !== selected)
    rememberUi(state)
  if (project === previous.present) return
  if (project.assets !== previous.present.assets)
    ensureMedia(
      Object.values(project.assets),
      new Set([...matteAssetIds(project), ...soundOnlyAssetIds(project)])
    )
  if (project.clips !== previous.present.clips) ensureStabilization(project)
  const opened =
    state.history.past.length === 0 && state.history.future.length === 0
  if (opened || !project.id) return
  projectSaves.schedule(project)
})

toolStore.subscribe((state) => {
  if (
    state.menu !== session.current.menu ||
    state.panelId !== session.current.panelId
  )
    remember({ ...session.current, menu: state.menu, panelId: state.panelId })
})

onSettle((playheadUs) => {
  if (playheadUs !== session.current.playheadUs)
    remember({ ...session.current, playheadUs })
})

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void flushEditor()
})
