import {
  type Asset,
  copyProject,
  type DecodedProject,
  decodeProject,
  decodeProjectSummary,
  encodeProject,
  type Project,
  pruneAssets,
} from '@trimo/core'
import { File } from 'expo-file-system'
import { copyChapters } from './chapters-storage'
import {
  deleteUnreferencedMedia,
  filesIn,
  projectsDir,
  readLibraryFile,
} from './library'
import { reportError } from './nexo'
import { orphanedAssets } from './orphaned-assets'
import { copyStoryboard } from './storyboard-storage'

const projectFile = (id: string) => new File(projectsDir(), `${id}.json`)

const files = () => filesIn(projectsDir())

export const projectExists = (id: string) => projectFile(id).exists

const historyFile = (id: string) => new File(projectsDir(), `${id}.history`)

export const readHistory = async (id: string) =>
  historyFile(id).exists ? readLibraryFile(historyFile(id)) : null

export const writeHistory = (id: string, history: string) =>
  historyFile(id).write(history)

export const saveProject = async (project: Project) => {
  const temp = new File(projectsDir(), `${project.id}.json.tmp`)
  await temp.write(encodeProject(project))
  await temp.move(projectFile(project.id), { overwrite: true })
}

export const loadProject = async (
  id: string
): Promise<DecodedProject | { _tag: 'Missing' }> => {
  const file = projectFile(id)
  if (!file.exists) return { _tag: 'Missing' }
  const json = await readLibraryFile(file)
  const decoded = decodeProject(json)
  if (decoded._tag !== 'Ok') {
    reportError(
      new Error(`Project file is ${decoded._tag}`),
      {
        area: 'project-load',
        result: decoded._tag,
      },
      decoded._tag === 'FromNewerVersion'
        ? { version: decoded.version }
        : undefined
    )
    return decoded
  }
  if (decoded.migratedFrom !== null)
    await new File(
      projectsDir(),
      `${id}.v${decoded.migratedFrom}.backup`
    ).write(json)
  const pruned = pruneAssets(decoded.project)
  if (pruned === decoded.project) return decoded
  const undoable = await readHistory(id)
  const orphaned = orphanedAssets(
    Object.values(decoded.project.assets).filter(
      (asset) => !(asset.id in pruned.assets)
    ),
    undoable === null ? [] : [undoable]
  )
  if (orphaned.length === 0) return decoded
  const project = {
    ...decoded.project,
    assets: Object.fromEntries(
      Object.entries(decoded.project.assets).filter(
        ([assetId]) => !orphaned.some((asset) => asset.id === assetId)
      )
    ),
  }
  await saveProject(project)
  void deleteOrphanedMedia(id, orphaned)
  return { ...decoded, project }
}

export const listProjects = async () => {
  const decoded = await Promise.all(
    files()
      .filter((file) => file.name.endsWith('.json'))
      .map(async (file) => decodeProjectSummary(await readLibraryFile(file)))
  )
  return decoded
    .flatMap((result) => (result._tag === 'Ok' ? [result.summary] : []))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

export const renameProject = async (id: string, name: string) => {
  const decoded = decodeProject(await readLibraryFile(projectFile(id)))
  if (decoded._tag !== 'Ok') return
  await saveProject({ ...decoded.project, name })
}

export const duplicateProject = async (
  id: string,
  copy: { id: string; name: string; now: number }
) => {
  const decoded = decodeProject(await readLibraryFile(projectFile(id)))
  if (decoded._tag !== 'Ok') return null
  const project = copyProject(decoded.project, copy)
  await saveProject(project)
  await copyStoryboard(id, project.id)
  await copyChapters(id, project.id)
  return project
}

export const deleteProject = async (id: string) => {
  const decoded = decodeProject(await readLibraryFile(projectFile(id)))
  if (decoded._tag !== 'Ok') return
  files()
    .filter((file) => file.name.startsWith(`${id}.`))
    .forEach((file) => file.delete())
  await deleteOrphanedMedia(id, [
    ...Object.values(decoded.project.assets),
    ...Object.values(decoded.project.luts ?? {}),
    ...Object.values(decoded.project.fonts ?? {}),
  ])
}

const deleteOrphanedMedia = (
  projectId: string,
  assets: readonly Pick<Asset, 'id' | 'uri'>[]
) =>
  deleteUnreferencedMedia(
    assets,
    files().filter((file) => file.name.startsWith(`${projectId}.`))
  )
