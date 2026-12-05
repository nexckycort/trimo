import { createFileRoute } from '@tanstack/react-router'
import { ProjectsPage } from '@/projects/projects-page'

export const Route = createFileRoute('/')({
  codeSplitGroupings: [],
  component: ProjectsPage,
})
