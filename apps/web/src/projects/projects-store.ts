import { createStore } from '@tanstack/react-store'
import { decodeProjectSummary } from '@trimo/core'
import { listFiles, readFile, writeText } from '@/storage/opfs'
import { createSaveQueue } from '@/storage/save-queue'
import {
  decodeIndex,
  encodeIndex,
  type IndexEntry,
  projectIdOf,
  PROJECTS_DIR,
  reconcile,
  staleIds,
  upsert,
} from './projects-index'

export { PROJECTS_DIR } from './projects-index'
const INDEX_PATH = 'projects-index.json'

export const projectPath = (id: string) => `${PROJECTS_DIR}/${id}.json`

export const projectsStore = createStore<{
  projects: readonly IndexEntry[]
}>({ projects: [] })

const indexWriter = createSaveQueue(
  (projects: readonly IndexEntry[]) =>
    writeText(INDEX_PATH, encodeIndex(projects)),
  { delayMs: 200, maxWaitMs: 1000 }
)

let loading: Promise<void> | null = null

export const loadProjects = () => {
  loading ??= readIndex().then(
    (projects) => {
      projectsStore.setState(() => ({ projects }))
    },
    (error: unknown) => {
      loading = null
      throw error
    }
  )
  return loading
}

export const updateIndex = async (
  id: string,
  change: (entry: IndexEntry | undefined) => IndexEntry | null
) => {
  await loadProjects()
  const projects = upsert(projectsStore.state.projects, id, change)
  if (projects === projectsStore.state.projects) return
  projectsStore.setState((state) => ({ ...state, projects }))
  indexWriter.schedule(projects)
}

export const flushIndex = () => indexWriter.flush()

const readIndex = async () => {
  const indexFile = await readFile(INDEX_PATH)
  const saved = decodeIndex(indexFile ? await indexFile.text() : null)
  const files = await Promise.all(
    (await listFiles(PROJECTS_DIR)).flatMap((handle) => {
      const id = projectIdOf(handle.name)
      return id ? [handle.getFile().then((file) => ({ id, file }))] : []
    })
  )
  const stale = new Set(
    staleIds(
      saved,
      files.map((entry) => ({
        id: entry.id,
        lastModified: entry.file.lastModified,
      })),
      indexFile?.lastModified ?? 0
    )
  )
  const summaries = await Promise.all(
    files
      .filter((entry) => stale.has(entry.id))
      .map(async (entry) => decodeProjectSummary(await entry.file.text()))
  )
  const projects = reconcile(
    saved,
    files.map((entry) => entry.id),
    summaries.flatMap((decoded) =>
      decoded._tag === 'Ok' ? [decoded.summary] : []
    )
  )
  if (stale.size > 0 || projects.length !== saved.length)
    indexWriter.schedule(projects)
  return projects
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void indexWriter.flush()
})
