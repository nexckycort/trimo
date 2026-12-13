import { useSelector } from '@tanstack/react-store'
import { strings } from '@/i18n/strings'
import { TemplateCard } from './template-card'
import { TemplateDialogsProvider } from './template-dialogs'
import { templatesStore } from './templates-store'

export function TemplatesSection() {
  const templates = useSelector(templatesStore, (state) => state.templates)
  if (templates.length === 0) return null
  return (
    <section
      aria-labelledby='templates-heading'
      className='flex shrink-0 flex-col gap-3 border-b px-6 py-4'
    >
      <h2 id='templates-heading' className='text-sm font-semibold'>
        {strings.templates.title}
      </h2>
      <TemplateDialogsProvider>
        <ul
          aria-label={strings.webTemplates.listLabel}
          className='flex gap-4 overflow-x-auto pb-1'
        >
          {templates.map((template) => (
            <li key={template.id}>
              <TemplateCard template={template} />
            </li>
          ))}
        </ul>
      </TemplateDialogsProvider>
    </section>
  )
}
