import {
  type Asset,
  type DecodedProject,
  decodeProject,
  decodeProjectSummary,
  encodeProject,
  type Project,
  pruneAssets,
} from '@trimo/core'
import { Directory, File, Paths } from 'expo-file-system'
import { deleteMediaFiles } from './media-cleanup'
import { orphanedAssets } from './orphaned-assets'

const projectsDir = () => {
  const dir = new Directory(Paths.document, 'projects')
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  return dir
}

const projectFile = (id: string) => new File(projectsDir(), `${id}.json`)

const files = () =>
  projectsDir()
    .list()
    .filter((entry): entry is File => entry instanceof File)

export const projectExists = (id: string) => projectFile(id).exists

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
  const json = await file.text()
  const decoded = decodeProject(json)
  if (decoded._tag !== 'Ok') return decoded
  if (decoded.migratedFrom !== null)
    await new File(
      projectsDir(),
      `${id}.v${decoded.migratedFrom}.backup`
    ).write(json)
  const project = pruneAssets(decoded.project)
  if (project === decoded.project) return decoded
  await saveProject(project)
  void deleteOrphanedMedia(
    id,
    Object.values(decoded.project.assets).filter(
      (asset) => !(asset.id in project.assets)
    )
  )
  return { ...decoded, project }
}

export const listProjects = async () => {
  const decoded = await Promise.all(
    files()
      .filter((file) => file.name.endsWith('.json'))
      .map(async (file) => decodeProjectSummary(await file.text()))
  )
  return decoded
    .flatMap((result) => (result._tag === 'Ok' ? [result.summary] : []))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

export const renameProject = async (id: string, name: string) => {
  const decoded = decodeProject(await projectFile(id).text())
  if (decoded._tag !== 'Ok') return
  await saveProject({ ...decoded.project, name })
}

export const deleteProject = async (id: string) => {
  const decoded = decodeProject(await projectFile(id).text())
  if (decoded._tag !== 'Ok') return
  files()
    .filter((file) => file.name.startsWith(`${id}.`))
    .forEach((file) => file.delete())
  await deleteOrphanedMedia(id, [
    ...Object.values(decoded.project.assets),
    ...Object.values(decoded.project.luts ?? {}),
  ])
}

const deleteOrphanedMedia = async (
  projectId: string,
  assets: readonly Pick<Asset, 'id' | 'uri'>[]
) => {
  if (assets.length === 0) return
  const others = await Promise.all(
    files()
      .filter((file) => !file.name.startsWith(`${projectId}.`))
      .map((file) => file.text())
  )
  deleteMediaFiles(orphanedAssets(assets, others))
}
