import { createStore } from '@tanstack/react-store'
import { type Project, projectEndUs, type Template } from '@trimo/core'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { renderCover } from '@/media/thumbnails'
import { loadProject } from '@/projects/project-storage'
import { fileExists, writeFile } from '@/storage/opfs'
import {
  deleteTemplate,
  listTemplates,
  projectsFromTemplates,
  renameTemplate,
  saveAsTemplate,
  templateCoverPath,
} from './template-storage'

export type TemplateEntry = {
  id: string
  name: string
  durationUs: number
  slotCount: number
  cover: string | null
}

export const templatesStore = createStore<{
  templates: readonly TemplateEntry[]
  fromTemplate: ReadonlySet<string>
}>({ templates: [], fromTemplate: new Set<string>() })

export const loadTemplates = async () => {
  const [templates, fromTemplate] = await Promise.all([
    listTemplates(),
    projectsFromTemplates(),
  ])
  const entries = await Promise.all(templates.map(toEntry))
  templatesStore.setState(() => ({ templates: entries, fromTemplate }))
  templates
    .filter((_, index) => entries[index]?.cover === null)
    .forEach(queueCover)
}

export const saveTemplateFrom = async (project: Project) => {
  const template = await saveAsTemplate(
    project,
    strings.templates.defaultName
  ).catch(() => null)
  if (!template) {
    toast.error(strings.templates.saveFailed)
    return
  }
  toast.success(strings.templates.saved(template.name))
  await loadTemplates()
}

export const saveProjectAsTemplate = async (projectId: string) => {
  const decoded = await loadProject(projectId)
  if (decoded._tag === 'Ok') return saveTemplateFrom(decoded.project)
  toast.error(strings.templates.saveFailed)
  return undefined
}

export const renameTemplateEntry = (id: string, name: string) =>
  changeTemplate(renameTemplate(id, name), strings.templates.saveFailed)

export const deleteTemplateEntry = (id: string) =>
  changeTemplate(deleteTemplate(id), strings.templates.deleteFailed)

const changeTemplate = async (
  change: ReturnType<typeof deleteTemplate>,
  failure: string
) => {
  const result = await change.catch(() => null)
  if (result !== 'Ok') {
    toast.error(
      result === null
        ? failure
        : {
            Missing: strings.templates.missing,
            Corrupt: strings.templates.corrupt,
            FromNewerVersion: strings.templates.fromNewerVersion,
          }[result]
    )
  }
  await loadTemplates().catch(() => {
    if (result === 'Ok') toast.error(failure)
  })
}

export const markProjectFromTemplate = (projectId: string) =>
  templatesStore.setState((state) => ({
    ...state,
    fromTemplate: new Set([...state.fromTemplate, projectId]),
  }))

const toEntry = async (template: Template): Promise<TemplateEntry> => ({
  id: template.id,
  name: template.name,
  durationUs: projectEndUs(template.project),
  slotCount: template.project.clips.length,
  cover: (await fileExists(templateCoverPath(template.id)))
    ? templateCoverPath(template.id)
    : null,
})

const queueCover = (template: Template) => {
  covers = covers
    .then(async () => {
      const cover = await renderCover(template.project).catch(() => null)
      if (!cover) return
      await writeFile(templateCoverPath(template.id), cover)
      templatesStore.setState((state) => ({
        ...state,
        templates: state.templates.map((entry) =>
          entry.id === template.id
            ? { ...entry, cover: templateCoverPath(template.id) }
            : entry
        ),
      }))
    })
    .catch(() => undefined)
}

let covers: Promise<void> = Promise.resolve()
