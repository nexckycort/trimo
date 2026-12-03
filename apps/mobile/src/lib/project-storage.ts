import {
  type DecodedProject,
  decodeProject,
  encodeProject,
  type Project,
} from '@trimo/core'
import { Directory, File, Paths } from 'expo-file-system'

const projectsDir = () => {
  const dir = new Directory(Paths.document, 'projects')
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  return dir
}

const projectFile = (id: string) => new File(projectsDir(), `${id}.json`)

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
  if (decoded._tag === 'Ok' && decoded.migratedFrom !== null)
    await new File(
      projectsDir(),
      `${id}.v${decoded.migratedFrom}.backup`
    ).write(json)
  return decoded
}

export const listProjects = async () => {
  const files = projectsDir()
    .list()
    .filter(
      (entry): entry is File =>
        entry instanceof File && entry.name.endsWith('.json')
    )
  const decoded = await Promise.all(
    files.map(async (file) => decodeProject(await file.text()))
  )
  return decoded
    .flatMap((result) => (result._tag === 'Ok' ? [result.project] : []))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

export const deleteProject = (id: string) => {
  const file = projectFile(id)
  if (file.exists) file.delete()
}
