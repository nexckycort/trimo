import type { Template } from '@trimo/core'
import { type ProjectRow, toProjectRow } from '@/projects/project-list'

export type TemplateRow = ProjectRow

export const toTemplateRow = (template: Template) => ({
  ...toProjectRow(template.project),
  id: template.id,
  name: template.name,
})
