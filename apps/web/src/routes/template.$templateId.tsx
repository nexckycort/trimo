import { createFileRoute } from '@tanstack/react-router'
import { discardPicks, openFill } from '@/templates/fill-store'
import { FillTemplatePage } from '@/templates/fill-template-page'
import { loadTemplate } from '@/templates/template-storage'

export const Route = createFileRoute('/template/$templateId')({
  loader: ({ params }) => {
    openFill(params.templateId)
    return loadTemplate(params.templateId)
  },
  shouldReload: false,
  gcTime: 0,
  onLeave: discardPicks,
  component: FillTemplatePage,
})
