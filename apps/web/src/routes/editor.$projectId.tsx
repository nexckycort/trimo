import { createFileRoute } from '@tanstack/react-router'
import { EditorPage } from '@/editor/editor-page'
import { closeProject, openProject } from '@/editor/editor-session'

export const Route = createFileRoute('/editor/$projectId')({
  loader: ({ params }) => openProject(params.projectId),
  shouldReload: false,
  gcTime: 0,
  onLeave: () => void closeProject(),
  component: EditorPage,
})
