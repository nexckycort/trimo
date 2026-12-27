import {
  createTemplate,
  type DecodedTemplate,
  decodePicks,
  decodeTemplate,
  encodePicks,
  encodeTemplate,
  isBuiltInTemplate,
  type Picks,
  type Project,
  type Template,
  uniqueName,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { File } from 'expo-file-system'
import { toTemplateRow } from '@/templates/template-row'
import { loadBuiltInTemplate } from './built-in-templates'
import {
  deleteUnreferencedMedia,
  filesIn,
  projectsDir,
  readLibraryFile,
  templatesDir,
} from './library'
import { createLibraryRows } from './library-rows'

const templateFile = (id: string) => new File(templatesDir(), `${id}.json`)

const picksFile = (id: string) => new File(templatesDir(), `${id}.picks`)

export const hasPicks = (templateId: string) => picksFile(templateId).exists

export const loadPicks = async (templateId: string): Promise<Picks> =>
  hasPicks(templateId)
    ? decodePicks(await readLibraryFile(picksFile(templateId)))
    : []

export const savePicks = (templateId: string, picks: Picks) =>
  picksFile(templateId).write(encodePicks(picks))

export const forgetPicks = (templateId: string) => {
  const file = picksFile(templateId)
  if (file.exists) file.delete()
}

const sourceFile = (projectId: string) =>
  new File(projectsDir(), `${projectId}.template`)

export const saveTemplate = async (template: Template) => {
  const temp = new File(templatesDir(), `${template.id}.json.tmp`)
  await temp.write(encodeTemplate(template))
  await temp.move(templateFile(template.id), { overwrite: true })
  rows.invalidate(template.id)
}

export const saveAsTemplate = async (
  project: Project,
  defaultName: (projectName: string) => string
) => {
  const taken = (await listTemplates()).map((template) => template.name)
  const template = createTemplate(project, {
    id: randomUUID(),
    name: uniqueName(defaultName(project.name), taken),
    now: Date.now(),
  })
  await saveTemplate(template)
  return template
}

const rows = createLibraryRows(async (file: File) => {
  const result = decodeTemplate(await readLibraryFile(file))
  return result._tag === 'Ok'
    ? {
        ...toTemplateRow(result.template),
        createdAt: result.template.createdAt,
      }
    : null
})

export const listTemplates = async () =>
  (await rows.list(filesIn(templatesDir()))).sort(
    (a, b) => b.createdAt - a.createdAt
  )

export const loadTemplate = async (
  id: string
): Promise<DecodedTemplate | { _tag: 'Missing' }> => {
  if (isBuiltInTemplate(id))
    return { _tag: 'Ok', template: await loadBuiltInTemplate(id) }
  const file = templateFile(id)
  if (!file.exists) return { _tag: 'Missing' }
  return decodeTemplate(await readLibraryFile(file))
}

export const renameTemplate = async (id: string, name: string) => {
  const decoded = await loadTemplate(id)
  if (decoded._tag !== 'Ok') return
  await saveTemplate({ ...decoded.template, name })
}

export const deleteTemplate = async (id: string) => {
  const decoded = await loadTemplate(id)
  if (decoded._tag !== 'Ok') return
  const picks = await loadPicks(id)
  const file = templateFile(id)
  file.delete()
  forgetPicks(id)
  rows.invalidate(id)
  await deleteUnreferencedMedia(
    [
      ...picks.filter((pick) => pick !== undefined),
      ...Object.values(decoded.template.project.assets),
      ...Object.values(decoded.template.project.luts ?? {}),
      ...Object.values(decoded.template.project.fonts ?? {}),
    ],
    [file]
  )
}

export const markFromTemplate = (projectId: string, templateId: string) =>
  sourceFile(projectId).write(templateId)

export const templateIdOf = async (projectId: string) => {
  const file = sourceFile(projectId)
  return file.exists ? (await file.text()).trim() : null
}

export const isFromTemplate = (projectId: string) =>
  sourceFile(projectId).exists
