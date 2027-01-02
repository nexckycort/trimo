import {
  copyProject,
  type DecodedProject,
  decodeProject,
  decodeProjectSummary,
  encodeProject,
  orphanedAssets,
  projectProblem,
  type Project,
  storedFiles,
  pruneAssets,
} from '@trimo/core'
import { recoverPreviousProject } from '@trimo/core/undo-history'
import { File } from 'expo-file-system'
import { strings } from '@/i18n/strings'
import {
  type ProjectRow,
  toProjectRow,
  unreadableRow,
} from '@/projects/project-list'
import { copyChapters } from './chapters-storage'
import {
  deleteUnreferencedMedia,
  projectsDir,
  readLibraryFile,
} from './library'
import { createLibraryRows } from './library-rows'
import { reportError } from './nexo'
import { recoverSavedProject, stageProject } from './project-recovery'
import { filesIn, storedFilesIn } from './stored-files'
import { copyStoryboard } from './storyboard-storage'

const projectFile = (id: string) => new File(projectsDir(), `${id}.json`)

export const projectExists = (id: string) => projectFile(id).exists

const historyFile = (id: string) => new File(projectsDir(), `${id}.history`)

export const recoveryCopy = (id: string, previous: Project | null) =>
  recoverSavedProject(id, previous, async (suffix) => {
    const file = new File(projectsDir(), id + suffix)
    return file.exists ? readLibraryFile(file) : null
  })

export const readHistory = async (id: string) => {
  const file = historyFile(id)
  return file.exists ? readLibraryFile(file) : null
}

export const writeHistory = async (id: string, history: string) => {
  const temp = new File(projectsDir(), `${id}.history.tmp`)
  await temp.write(history)
  if ((await temp.text()) !== history)
    throw new Error('Incomplete history write')
  await temp.move(historyFile(id), { overwrite: true })
}

export const saveProject = async (project: Project) => {
  const temp = new File(projectsDir(), `${project.id}.json.tmp`)
  await stageProject(project.id, encodeProject(project), temp)
  await temp.move(projectFile(project.id), { overwrite: true })
  rows.invalidate(project.id)
}

const readProject = async (
  id: string
): Promise<DecodedProject | { _tag: 'Missing' }> => {
  const file = projectFile(id)
  if (!file.exists) return { _tag: 'Missing' }
  const json = await readLibraryFile(file).catch((error: unknown) => {
    reportError(error, { area: 'project-load', result: 'Unreadable' })
    return null
  })
  if (json === null) return { _tag: 'Corrupt' }
  const decoded = decodeProject(json)
  if (decoded._tag !== 'Ok') {
    reportError(
      new Error(
        decoded._tag === 'Corrupt'
          ? `Project file is Corrupt → Caused by: ${projectProblem(json)}`
          : `Project file is ${decoded._tag}`
      ),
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
  if (decoded.project.id !== id) return { _tag: 'Corrupt' }
  if (decoded.migratedFrom !== null)
    await new File(
      projectsDir(),
      `${id}.v${decoded.migratedFrom}.backup`
    ).write(json)
  const latest = await recoveryCopy(id, decoded.project)
  return latest ? { ...decoded, project: latest } : decoded
}

export const loadProject = async (id: string) => {
  const decoded = await readProject(id)
  if (decoded._tag !== 'Ok') return decoded
  const pruned = pruneAssets(decoded.project)
  if (pruned === decoded.project) return decoded
  const undoable = await readHistory(id).catch(() => undefined)
  if (undoable === undefined) return decoded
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
  void deleteUnreferencedMedia(orphaned, id)
  return { ...decoded, project }
}

const rows = createLibraryRows(
  async (file: File): Promise<ProjectRow> => {
    const result = decodeProjectSummary(await readLibraryFile(file))
    if (result._tag === 'Ok' && result.summary.id === file.name.slice(0, -5))
      return toProjectRow(result.summary)
    if (result._tag === 'Corrupt') {
      const id = file.name.slice(0, -5)
      const history = await readHistory(id).catch(() => null)
      const backup = await recoveryCopy(id, recoverPreviousProject(history, id))
      if (backup) return toProjectRow(backup)
    }
    reportError(new Error('Unreadable project summary'), {
      area: 'project-list',
      result: result._tag,
    })
    return unreadableRow(
      file,
      result._tag === 'FromNewerVersion'
        ? strings.editor.fromNewerVersion
        : strings.editor.corrupt
    )
  },
  (error, file) => {
    reportError(error, { area: 'project-list' })
    return {
      ...unreadableRow(file, strings.projects.listFailed),
      retryable: true,
    }
  }
)

export const listProjects = async () =>
  (await rows.list(filesIn(projectsDir()))).sort(
    (a, b) => b.updatedAt - a.updatedAt
  )

export const renameProject = async (id: string, name: string) => {
  const decoded = await readProject(id)
  if (decoded._tag !== 'Ok') throw new Error(decoded._tag)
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
  if (decoded._tag !== 'Ok') throw new Error(decoded._tag)
  const own = await storedFilesIn(projectsDir())
  own
    .filter(({ name }) => name.startsWith(`${id}.`))
    .forEach((file) => file.open().delete())
  rows.invalidate(id)
  await deleteUnreferencedMedia(storedFiles(decoded.project), id)
}
