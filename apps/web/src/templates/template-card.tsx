import { useNavigate } from '@tanstack/react-router'
import { formatTimecode } from '@trimo/core'
import DeleteIcon from '~icons/material-symbols/delete-outline'
import EditIcon from '~icons/material-symbols/edit-outline'
import MoreIcon from '~icons/material-symbols/more-vert'
import MovieIcon from '~icons/material-symbols/movie-outline'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { strings } from '@/i18n/strings'
import { useOpfsUrl } from '@/storage/use-opfs-url'
import { pickForTemplate } from './fill-store'
import { useTemplateDialogs } from './template-dialogs'
import type { TemplateEntry } from './templates-store'

export function TemplateCard({ template }: { template: TemplateEntry }) {
  const dialogs = useTemplateDialogs()
  const navigate = useNavigate()
  const use = async () => {
    await pickForTemplate(template.id, template.slotCount)
    await navigate({
      to: '/template/$templateId',
      params: { templateId: template.id },
    })
  }
  return (
    <div className='group relative flex w-56 shrink-0 flex-col gap-2'>
      <button
        type='button'
        aria-label={strings.webTemplates.use(template.name)}
        onClick={() => void use()}
        onKeyDown={(event) => {
          if (event.key === 'F2') dialogs.ask('rename', template)
          if (event.key === 'Delete') dialogs.ask('delete', template)
        }}
        className='flex flex-col gap-2 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50'
      >
        <TemplateCover template={template} />
        <TemplateCaption template={template} />
      </button>
      <TemplateMenu template={template} />
    </div>
  )
}

function TemplateCover({ template }: { template: TemplateEntry }) {
  const url = useOpfsUrl(template.cover, template.cover)
  return (
    <span className='relative flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground'>
      {url ? (
        <img
          src={url}
          alt=''
          decoding='async'
          className='size-full object-cover'
        />
      ) : (
        <MovieIcon className='size-8' />
      )}
      <span className='absolute bottom-2 left-2 rounded-md bg-media-scrim px-1.5 py-0.5 text-xs font-medium text-media-foreground tabular-nums'>
        {formatTimecode(template.durationUs)}
      </span>
    </span>
  )
}

function TemplateCaption({ template }: { template: TemplateEntry }) {
  return (
    <span className='flex min-w-0 flex-col px-1 text-left'>
      <span className='truncate text-sm font-medium'>{template.name}</span>
      <span className='truncate text-xs text-muted-foreground'>
        {strings.templates.slotCount(template.slotCount)}
      </span>
    </span>
  )
}

function TemplateMenu({ template }: { template: TemplateEntry }) {
  const dialogs = useTemplateDialogs()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant='secondary'
          size='icon'
          aria-label={strings.templates.moreOptions(template.name)}
          className='absolute top-2 right-2 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100'
        >
          <MoreIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end'>
        <DropdownMenuItem onSelect={() => dialogs.ask('rename', template)}>
          <EditIcon />
          {strings.projects.rename}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant='destructive'
          onSelect={() => dialogs.ask('delete', template)}
        >
          <DeleteIcon />
          {strings.webProjects.delete}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
