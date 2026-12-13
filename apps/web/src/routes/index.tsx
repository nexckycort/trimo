import { createFileRoute } from '@tanstack/react-router'
import { ProjectsPage } from '@/projects/projects-page'
import { loadProjects } from '@/projects/projects-store'
import { loadTemplates } from '@/templates/templates-store'

export const Route = createFileRoute('/')({
  codeSplitGroupings: [],
  loader: () => Promise.all([loadProjects(), loadTemplates()]),
  component: ProjectsPage,
})
