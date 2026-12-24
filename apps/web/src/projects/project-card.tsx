import { Link } from '@tanstack/react-router'
import { useSelector } from '@tanstack/react-store'
import { formatTimecode } from '@trimo/core'
import { useState, type KeyboardEvent } from 'react'
import { toast } from 'sonner'
import ContentCopyIcon from '~icons/material-symbols/content-copy-outline'
import DashboardCustomizeIcon from '~icons/material-symbols/dashboard-customize-outline'
import DeleteIcon from '~icons/material-symbols/delete-outline'
import EditIcon from '~icons/material-symbols/edit-outline'
import IosShareIcon from '~icons/material-symbols/ios-share'
import MoreIcon from '~icons/material-symbols/more-vert'
import MovieIcon from '~icons/material-symbols/movie-outline'
import SendToMobileIcon from '~icons/material-symbols/send-to-mobile'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { language, strings } from '@/i18n/strings'
import { exportWithProgress } from '@/project-io/archive-toasts'
import { SendToPhoneDialog } from '@/project-io/transfer/send-to-phone-button'
import { useOpfsUrl } from '@/storage/use-opfs-url'
import {
  saveProjectAsTemplate,
  templatesStore,
} from '@/templates/templates-store'
import { useProjectDialogs } from './project-dialogs'
import { duplicateProject, loadProject } from './project-storage'
import type { IndexEntry } from './projects-index'
import { relativeTime } from './relative-time'

const relativeFormat = new Intl.RelativeTimeFormat(language, {
  numeric: 'auto',
})

export function ProjectCard({
  project,
  index,
  tabIndex,
  now,
}: {
  project: IndexEntry
  index: number
  tabIndex: 0 | -1
  now: number
}) {
  const dialogs = useProjectDialogs()
  const fromTemplate = useSelector(templatesStore, (state) =>
    state.fromTemplate.has(project.id)
  )
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'F2') dialogs.ask('rename', project)
    if (event.key === 'Delete') dialogs.ask('delete', project)
  }
  return (
    <div className='group relative flex min-w-0 flex-col gap-2'>
      <Link
        to={fromTemplate ? '/template-editor/$projectId' : '/editor/$projectId'}
        params={{ projectId: project.id }}
        data-project-index={index}
        tabIndex={tabIndex}
        aria-label={strings.webProjects.open(project.name)}
        onKeyDown={onKeyDown}
        className='flex flex-col gap-2 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50'
      >
        <ProjectThumbnail project={project} />
        <span className='flex min-w-0 flex-col px-1'>
          <span className='truncate text-sm font-medium'>{project.name}</span>
          <span className='truncate text-xs text-muted-foreground'>
            {project.clipCount === 0
              ? strings.webProjects.noClips
              : `${formatTimecode(project.durationUs)} · ${strings.projects.clipCount(project.clipCount)}`}
            {' · '}
            {strings.webProjects.edited(
              relativeTime(project.updatedAt, now, relativeFormat)
            )}
          </span>
        </span>
      </Link>
      <ProjectMenu project={project} tabIndex={tabIndex} />
    </div>
  )
}

function ProjectThumbnail({ project }: { project: IndexEntry }) {
  const url = useOpfsUrl(project.thumbnail, project.thumbnailOf)
  return (
    <span className='flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground'>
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
    </span>
  )
}

function ProjectMenu({
  project,
  tabIndex,
}: {
  project: IndexEntry
  tabIndex: 0 | -1
}) {
  const dialogs = useProjectDialogs()
  const [sendOpen, setSendOpen] = useState(false)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant='secondary'
            size='icon'
            tabIndex={tabIndex}
            aria-label={strings.projects.moreOptions(project.name)}
            className='absolute top-2 right-2 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100'
          >
            <MoreIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          <DropdownMenuItem onSelect={() => dialogs.ask('rename', project)}>
            <EditIcon />
            {strings.projects.rename}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              const now = Date.now()
              void duplicateProject(project.id, {
                id: crypto.randomUUID(),
                name: strings.webProjects.copyName(project.name),
                now,
              }).catch(() => toast.error(strings.webProjects.saveFailed))
            }}
          >
            <ContentCopyIcon />
            {strings.webProjects.duplicate}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void exportWithProgress(project)}>
            <IosShareIcon />
            {strings.archive.export}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setSendOpen(true)}>
            <SendToMobileIcon />
            {strings.transfer.send}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => void saveProjectAsTemplate(project.id)}
          >
            <DashboardCustomizeIcon />
            {strings.templates.saveAsTemplate}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant='destructive'
            onSelect={() => dialogs.ask('delete', project)}
          >
            <DeleteIcon />
            {strings.webProjects.delete}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <SendToPhoneDialog
        readProject={() => readStoredProject(project.id)}
        open={sendOpen}
        onOpenChange={setSendOpen}
      />
    </>
  )
}

const readStoredProject = async (id: string) => {
  const loaded = await loadProject(id)
  return loaded._tag === 'Ok' ? loaded.project : null
}
