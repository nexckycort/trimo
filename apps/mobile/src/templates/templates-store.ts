import { assignPicks, type Project } from '@trimo/core'
import { create } from 'zustand'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { reportError } from '@/lib/nexo'
import {
  deleteProject,
  listProjects,
  loadProject,
  renameProject,
} from '@/lib/project-storage'
import { flushSave } from '@/lib/save-queue'
import { pickForSlots } from '@/lib/template-media'
import {
  deleteTemplate,
  hasPicks,
  isFromTemplate,
  listTemplates,
  loadTemplate,
  renameTemplate,
  saveAsTemplate,
  savePicks,
} from '@/lib/template-storage'
import type { ProjectRow } from '@/projects/project-list'
import type { TemplateRow } from './template-row'

export const useTemplates = create<{
  rows: TemplateRow[]
  drafts: ProjectRow[]
}>()(() => ({ rows: [], drafts: [] }))

export const pickForTemplate = async (
  row: Pick<TemplateRow, 'id' | 'clipCount' | 'unreadable'>
) => {
  if (row.unreadable || hasPicks(row.id)) return
  const picks = await pickForSlots(row.id, row.clipCount)
  if (picks.length === 0) return
  const loaded = await loadTemplate(row.id)
  if (loaded._tag === 'Ok')
    await savePicks(row.id, assignPicks(loaded.template, picks))
}

export const refreshDrafts = async () => {
  await flushSave()
  const projects = await listProjects()
  useTemplates.setState({
    drafts: projects
      .filter((project) => isFromTemplate(project.id))
      .slice(0, MAX_DRAFTS),
  })
}

const MAX_DRAFTS = 10

export const renameDraft = (id: string, name: string) => {
  void renameProject(id, name)
    .then(refreshDrafts)
    .catch((error: unknown) => {
      reportError(error, { area: 'project-rename' })
      toast(strings.projects.saveFailed)
    })
}

export const deleteDraft = (id: string) => {
  void deleteProject(id)
    .then(refreshDrafts)
    .catch((error: unknown) => {
      reportError(error, { area: 'project-delete' })
      toast(strings.projects.deleteFailed)
    })
}

let revision = 0

export const refreshTemplates = async () => {
  const requested = ++revision
  const rows = await listTemplates()
  if (requested === revision) useTemplates.setState({ rows })
}

export const saveTemplateFrom = async (project: Project) => {
  const template = await saveAsTemplate(project, strings.templates.defaultName)
  void refreshTemplates()
  return template
}

export const saveProjectAsTemplate = async (projectId: string) => {
  await flushSave()
  const decoded = await loadProject(projectId)
  return decoded._tag === 'Ok' ? saveTemplateFrom(decoded.project) : null
}

export const renameTemplateRow = (id: string, name: string) => {
  revision++
  useTemplates.setState((state) => ({
    rows: state.rows.map((row) => (row.id === id ? { ...row, name } : row)),
  }))
  void renameTemplate(id, name)
}

export const deleteTemplateRow = (id: string) => {
  revision++
  useTemplates.setState((state) => ({
    rows: state.rows.filter((row) => row.id !== id),
  }))
  void deleteTemplate(id)
}
