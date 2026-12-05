import { createFileRoute } from '@tanstack/react-router'
import { EditorPage } from '@/editor/editor-page'
import { flushEditor, openProject } from '@/editor/editor-session'

export const Route = createFileRoute('/editor/$projectId')({
  loader: ({ params }) => openProject(params.projectId),
  shouldReload: false,
  onLeave: () => void flushEditor(),
  component: EditorPage,
})
