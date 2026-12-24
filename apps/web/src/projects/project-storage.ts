import {
  type Asset,
  copyProject,
  type DecodedProject,
  decodeProject,
  encodeProject,
  createProject,
  type Project,
  uniqueName,
} from '@trimo/core'
import { copyChapters } from '@/editor/chapters/chapters-storage'
import { language } from '@/i18n/strings'
import { cancelProxies } from '@/media/proxy-queue'
import {
  listFiles,
  readFile,
  readText,
  removeFile,
  requestPersistence,
  writeFile,
  writeText,
} from '@/storage/opfs'
import { orphanedAssets } from '@/storage/orphaned-assets'
import { FONT_LIBRARY_PATH, FONTS_DIR } from './font-library-storage'
import {
  checkpointFiles,
  checkpointPrefix,
  readCheckpoint,
} from './project-checkpoints'
import { whileHolding } from './project-lock'
import { indexEntry } from './projects-index'
import {
  loadProjects,
  PROJECTS_DIR,
  projectPath,
  projectsStore,
  updateIndex,
} from './projects-store'

export const MEDIA_DIR = 'media'
export const LUTS_DIR = 'luts'
export const PROXIES_DIR = 'proxies'
export const TEMPLATES_DIR = 'templates'
export const LOOK_PRESETS_PATH = 'look-presets.json'
const THUMBNAILS_DIR = 'thumbnails'

export const proxyPath = (assetId: string) => `${PROXIES_DIR}/${assetId}.mp4`
export const thumbnailPath = (projectId: string) =>
  `${THUMBNAILS_DIR}/${projectId}.webp`
const historyPath = (id: string) => `${PROJECTS_DIR}/${id}.history`
const storyboardPath = (id: string) => `${PROJECTS_DIR}/${id}.storyboard`
const sessionPath = (id: string) => `${PROJECTS_DIR}/${id}.session`

export const readHistory = (id: string) => readText(historyPath(id))
export const writeHistory = (id: string, history: string) =>
  writeText(historyPath(id), history)

export const readSession = (id: string) => readText(sessionPath(id))
export const writeSession = (id: string, session: string) =>
  writeText(sessionPath(id), session)

export const readStoryboard = (id: string) => readText(storyboardPath(id))
export const writeStoryboard = (id: string, text: string) =>
  writeText(storyboardPath(id), text)

export const saveProject = async (project: Project) => {
  void requestPersistence()
  await writeText(projectPath(project.id), encodeProject(project))
  await updateIndex(project.id, (entry) => indexEntry(project, entry))
}

export const createStoredProject = async (name?: string) => {
  await loadProjects()
  const now = Date.now()
  const project = createProject({
    id: crypto.randomUUID(),
    name:
      name ??
      uniqueName(
        new Date(now).toLocaleDateString(language),
        projectsStore.state.projects.map((entry) => entry.name)
      ),
    now,
  })
  await saveProject(project)
  return project.id
}

export const loadProject = async (id: string) => {
  const decoded = await readProject(id)
  return decoded
}

export const markOpened = (id: string, now: number) =>
  updateIndex(id, (entry) => (entry ? { ...entry, openedAt: now } : null))

export const renameProject = (id: string, name: string) =>
  whileHolding(id, async () => {
    const decoded = await readProject(id)
    if (decoded._tag !== 'Ok') return decoded._tag
    await saveProject({ ...decoded.project, name })
    return 'Ok' as const
  })

export const duplicateProject = async (
  id: string,
  copy: { id: string; name: string; now: number }
) => {
  const decoded = decodeProject((await readText(projectPath(id))) ?? '')
  if (decoded._tag !== 'Ok') return
  const source = projectsStore.state.projects.find((entry) => entry.id === id)
  const storyboard = await readStoryboard(id)
  if (storyboard !== null) await writeStoryboard(copy.id, storyboard)
  const thumbnail = await readFile(thumbnailPath(id))
  if (thumbnail) await writeFile(thumbnailPath(copy.id), thumbnail)
  await writeText(
    projectPath(copy.id),
    encodeProject(copyProject(decoded.project, copy))
  )
  await copyChapters(id, copy.id)
  await updateIndex(copy.id, () => ({
    ...indexEntry({ ...decoded.project, id: copy.id, name: copy.name }),
    updatedAt: copy.now,
    openedAt: copy.now,
    thumbnail: thumbnail ? thumbnailPath(copy.id) : null,
    thumbnailOf: thumbnail ? (source?.thumbnailOf ?? null) : null,
  }))
}

export const deleteProject = (id: string) =>
  whileHolding(id, async () => {
    const decoded = decodeProject((await readText(projectPath(id))) ?? '')
    if (decoded._tag === 'FromNewerVersion') return decoded._tag
    const checkpoints = await Promise.all(
      (await checkpointFiles(id)).map(async (file) => {
        const entry = readCheckpoint(id, await (await file.getFile()).text())
        return entry
          ? [
              ...Object.values(entry.project.assets),
              ...Object.values(entry.project.luts ?? {}),
              ...Object.values(entry.project.fonts ?? {}),
            ]
          : []
      })
    )
    await updateIndex(id, () => null)
    const own = (await listFiles(PROJECTS_DIR))
      .map((handle) => handle.name)
      .filter((name) => name.startsWith(`${id}.`))
    await Promise.all([
      ...own.map((name) => removeFile(`${PROJECTS_DIR}/${name}`)),
      removeFile(thumbnailPath(id)),
    ])
    await deleteOrphanedMedia(id, [
      ...checkpoints.flat(),
      ...(decoded._tag === 'Ok'
        ? [
            ...Object.values(decoded.project.assets),
            ...Object.values(decoded.project.luts ?? {}),
            ...Object.values(decoded.project.fonts ?? {}),
          ]
        : []),
    ])
    return 'Ok' as const
  })

const readProject = async (
  id: string
): Promise<DecodedProject | { _tag: 'Missing' }> => {
  const json = await readText(projectPath(id))
  if (json === null) return { _tag: 'Missing' }
  const decoded = decodeProject(json)
  if (decoded._tag === 'Ok' && decoded.migratedFrom !== null)
    await writeText(
      `${PROJECTS_DIR}/${id}.v${decoded.migratedFrom}.backup`,
      json
    )
  return decoded
}

const deleteOrphanedMedia = async (
  projectId: string | null,
  assets: readonly Pick<Asset, 'id' | 'uri'>[]
) => {
  if (assets.length === 0) return
  const others = await Promise.all([
    ...(await listFiles(PROJECTS_DIR))
      .filter(
        (handle) =>
          projectId === null ||
          !handle.name.startsWith(`${projectId}.`) ||
          handle.name.startsWith(checkpointPrefix(projectId))
      )
      .map(async (handle) => (await handle.getFile()).text()),
    ...(await listFiles(TEMPLATES_DIR)).map(async (handle) =>
      (await handle.getFile()).text()
    ),
    readText(LOOK_PRESETS_PATH).then((json) => json ?? ''),
    readText(FONT_LIBRARY_PATH).then((json) => json ?? ''),
  ])
  const orphaned = orphanedAssets(assets, others)
  await Promise.all(
    orphaned
      .filter((asset) =>
        [MEDIA_DIR, LUTS_DIR, FONTS_DIR].some((dir) =>
          asset.uri.startsWith(`${dir}/`)
        )
      )
      .map((asset) => removeFile(asset.uri))
  )
  await cancelProxies(new Set(orphaned.map((asset) => asset.id)))
  const derived = (await listFiles(PROXIES_DIR)).map((handle) => handle.name)
  await Promise.all(
    orphaned.flatMap((asset) =>
      derived
        .filter((name) => name.startsWith(`${asset.id}.`))
        .map((name) => removeFile(`${PROXIES_DIR}/${name}`))
    )
  )
}

export const deleteUnreferencedMedia = (
  assets: readonly Pick<Asset, 'id' | 'uri'>[]
) => deleteOrphanedMedia(null, assets)

export const deleteAssetsMedia = (
  projectId: string,
  assets: readonly Pick<Asset, 'id' | 'uri'>[]
) => deleteOrphanedMedia(projectId, assets)
