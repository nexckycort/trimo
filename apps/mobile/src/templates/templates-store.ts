import { type Picks, type Project } from '@trimo/core'
import { create } from 'zustand'
import { strings } from '@/i18n/strings'
import { pickMedia } from '@/lib/media-import'
import { loadProject } from '@/lib/project-storage'
import { flushSave } from '@/lib/save-queue'
import {
  deleteTemplate,
  listTemplates,
  renameTemplate,
  saveAsTemplate,
} from '@/lib/template-storage'
import { type TemplateRow, toTemplateRow } from './template-row'

export const useTemplates = create<{
  rows: TemplateRow[]
  picked: { templateId: string; picks: Picks }
}>()(() => ({ rows: [], picked: { templateId: '', picks: [] } }))

export const pickForTemplate = async (
  row: Pick<TemplateRow, 'id' | 'clipCount'>
) => {
  const picks = await pickMedia(row.clipCount)
  useTemplates.setState({ picked: { templateId: row.id, picks } })
}

export const pendingPicks = (templateId: string): Picks => {
  const picked = useTemplates.getState().picked
  return picked.templateId === templateId ? picked.picks : []
}

export const refreshTemplates = async () =>
  useTemplates.setState({ rows: (await listTemplates()).map(toTemplateRow) })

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
  useTemplates.setState((state) => ({
    rows: state.rows.map((row) => (row.id === id ? { ...row, name } : row)),
  }))
  void renameTemplate(id, name)
}

export const deleteTemplateRow = (id: string) => {
  useTemplates.setState((state) => ({
    rows: state.rows.filter((row) => row.id !== id),
  }))
  void deleteTemplate(id)
}
