import type { Project } from './project.ts'

export const copyProject = (
  project: Project,
  copy: { id: string; name: string; now: number }
): Project => ({
  ...project,
  id: copy.id,
  name: copy.name,
  createdAt: copy.now,
  updatedAt: copy.now,
})
