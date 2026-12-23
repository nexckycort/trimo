import {
  createTemplate,
  type DecodedTemplate,
  decodeTemplate,
  encodeTemplate,
  type Project,
  type Template,
  uniqueName,
} from '@trimo/core'
import {
  deleteUnreferencedMedia,
  TEMPLATES_DIR,
} from '@/projects/project-storage'
import { PROJECTS_DIR } from '@/projects/projects-store'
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
  await writeText(templatePath(template.id), encodeTemplate(template))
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
  if (decoded._tag !== 'Ok') return
  await saveTemplate({ ...decoded.template, name })
}

export const deleteTemplate = async (id: string) => {
  const decoded = await loadTemplate(id)
  if (decoded._tag !== 'Ok') return
  await Promise.all([
    removeFile(templatePath(id)),
    removeFile(templateCoverPath(id)),
  ])
  await deleteUnreferencedMedia([
    ...Object.values(decoded.template.project.assets),
    ...Object.values(decoded.template.project.luts ?? {}),
    ...Object.values(decoded.template.project.fonts ?? {}),
  ])
}

export const markFromTemplate = (projectId: string, templateId: string) =>
  writeText(sourcePath(projectId), templateId)

export const templateIdOf = async (projectId: string) =>
  (await readText(sourcePath(projectId)))?.trim() || null

export const projectsFromTemplates = async () =>
  new Set(
    (await listFiles(PROJECTS_DIR)).flatMap((handle) => {
      const id = /^([A-Za-z0-9_-]+)\.template$/.exec(handle.name)?.[1]
      return id ? [id] : []
    })
  )
