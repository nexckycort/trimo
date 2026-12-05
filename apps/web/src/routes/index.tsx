import { createFileRoute } from '@tanstack/react-router'
import { ProjectsPage } from '@/projects/projects-page'
import { loadProjects } from '@/projects/projects-store'

export const Route = createFileRoute('/')({
  codeSplitGroupings: [],
  loader: () => loadProjects(),
  component: ProjectsPage,
})
