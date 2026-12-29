import {
  createTemplate,
  type DecodedTemplate,
  decodeTemplate,
  encodeTemplate,
  type Project,
  storedFiles,
  type Template,
  uniqueName,
} from '@trimo/core'
import {
  deleteUnreferencedMedia,
  saveProject,
  TEMPLATES_DIR,
} from '@/projects/project-storage'
import { loadProjects, PROJECTS_DIR } from '@/projects/projects-store'
import { projectMedia, writeMediaReferences } from '@/storage/media-references'
import {
  listFiles,
  readText,
  removeFile,
  requestPersistence,
  writeText,
} from '@/storage/opfs'

export const templateCoverPath = (id: string) =>
  `thumbnails/template-${id}.webp`

const templatePath = (id: string) => `${TEMPLATES_DIR}/${id}.json`
const sourcePath = (projectId: string) =>
  `${PROJECTS_DIR}/${projectId}.template`

export const saveTemplate = async (template: Template) => {
  void requestPersistence()
  await writeMediaReferences(
    templatePath(template.id),
    encodeTemplate(template),
    projectMedia(template.project)
  )
}

export const saveAsTemplate = async (
  project: Project,
  defaultName: (projectName: string) => string
) => {
  const taken = (await listTemplates()).map((template) => template.name)
  const template = createTemplate(project, {
    id: crypto.randomUUID(),
    name: uniqueName(defaultName(project.name), taken),
    now: Date.now(),
  })
  await saveTemplate(template)
  return template
}

export const listTemplates = async () => {
  const decoded = await Promise.all(
    (await listFiles(TEMPLATES_DIR))
      .filter((handle) => handle.name.endsWith('.json'))
      .map(async (handle) =>
        decodeTemplate(await (await handle.getFile()).text())
      )
  )
  return decoded
    .flatMap((result) => (result._tag === 'Ok' ? [result.template] : []))
    .sort((a, b) => b.createdAt - a.createdAt)
}

export const loadTemplate = async (
  id: string
): Promise<DecodedTemplate | { _tag: 'Missing' }> => {
  const json = await readText(templatePath(id))
  if (json === null) return { _tag: 'Missing' }
  return decodeTemplate(json)
}

export const renameTemplate = async (id: string, name: string) => {
  const decoded = await loadTemplate(id)
  if (decoded._tag !== 'Ok') return decoded._tag
  await saveTemplate({ ...decoded.template, name })
  return decoded._tag
}

export const deleteTemplate = async (id: string) => {
  const decoded = await loadTemplate(id)
  if (decoded._tag !== 'Ok') return decoded._tag
  await Promise.all([
    removeFile(templatePath(id)),
    removeFile(templateCoverPath(id)),
  ])
  await deleteUnreferencedMedia(storedFiles(decoded.template.project))
  return decoded._tag
}

export const saveFromTemplate = async (
  project: Project,
  templateId: string
) => {
  await loadProjects()
  await writeText(sourcePath(project.id), templateId)
    .then(() => saveProject(project))
    .catch(async (error: unknown) => {
      await removeFile(sourcePath(project.id))
      throw error
    })
}

export const templateIdOf = async (projectId: string) =>
  (await readText(sourcePath(projectId)))?.trim() || null

export const projectsFromTemplates = async () =>
  new Set(
    (await listFiles(PROJECTS_DIR)).flatMap((handle) => {
      const id = /^([A-Za-z0-9_-]+)\.template$/.exec(handle.name)?.[1]
      return id ? [id] : []
    })
  )
