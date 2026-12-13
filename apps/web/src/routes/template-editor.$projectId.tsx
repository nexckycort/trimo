import { createFileRoute } from '@tanstack/react-router'
import { closeProject, openProject } from '@/editor/editor-session'
import { TemplateEditorPage } from '@/templates/template-editor-page'
import { loadTemplate, templateIdOf } from '@/templates/template-storage'

export const Route = createFileRoute('/template-editor/$projectId')({
  loader: async ({ params }) => {
    const opened = await openProject(params.projectId)
    const templateId =
      opened === 'Ok' ? await templateIdOf(params.projectId) : null
    const template = templateId ? await loadTemplate(templateId) : null
    return {
      opened,
      template: template?._tag === 'Ok' ? template.template : null,
    }
  },
  shouldReload: false,
  gcTime: 0,
  onLeave: () => void closeProject(),
  component: TemplateEditorPage,
})
