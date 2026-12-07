import type { Template } from '@trimo/core'
import { toProjectRow } from '@/projects/project-list'

export type TemplateRow = ReturnType<typeof toTemplateRow>

export const toTemplateRow = (template: Template) => ({
  ...toProjectRow(template.project),
  id: template.id,
  name: template.name,
})
