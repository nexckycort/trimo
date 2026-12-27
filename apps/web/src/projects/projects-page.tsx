import { Link } from '@tanstack/react-router'
import { useSelector } from '@tanstack/react-store'
import { type ProjectSort, visibleProjects } from '@trimo/core'
import { useEffect, useState } from 'react'
import MovieIcon from '~icons/material-symbols/movie-outline'
import SearchOffIcon from '~icons/material-symbols/search-off'
import { ConnectAgentButton } from '@/agent/connect-agent-button'
import { buttonVariants } from '@/components/ui/button-variants'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { HelpDialog } from '@/feedback/help-dialog'
import { language, strings } from '@/i18n/strings'
import { FileDropZone } from '@/media/file-drop-zone'
import { trimProxies } from '@/media/proxy-budget'
import { refreshThumbnails } from '@/media/thumbnails'
import { reportError } from '@/nexo/nexo'
import {
  importWithProgress,
  isProjectArchive,
} from '@/project-io/archive-toasts'
import { ImportProjectButton } from '@/project-io/import-project-button'
import { ReceiveFromPhoneButton } from '@/project-io/transfer/receive-from-phone-button'
import { sweepStaging } from '@/project-io/transfer/staging'
import { AboutDialog } from '@/settings/about-dialog'
import { LanguageMenu } from '@/settings/language-menu'
import { ThemeMenu } from '@/settings/theme-menu'
import { TemplatesSection } from '@/templates/templates-section'
import { BrandKitsButton } from './brand-kits-button'
import { NewProjectButton, useCreateProject } from './new-project-button'
import { ProjectDialogsProvider } from './project-dialogs'
import { ProjectGrid } from './project-grid'
import { projectsStore } from './projects-store'
import { ProjectsToolbar } from './projects-toolbar'

const collator = new Intl.Collator(language, {
  sensitivity: 'base',
  numeric: true,
})

export function ProjectsPage() {
  const projects = useSelector(projectsStore, (state) => state.projects)
  const create = useCreateProject()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<ProjectSort>('recent')
  const visible = visibleProjects(projects, query, sort, collator)
  useEffect(() => refreshThumbnails(projects), [projects])
  useEffect(() => {
    const idle = requestIdleCallback(
      () =>
        void Promise.all([trimProxies(), sweepStaging()]).catch(
          (error: unknown) => reportError(error, { area: 'storage-upkeep' })
        )
    )
    return () => cancelIdleCallback(idle)
  }, [])
  return (
    <div className='flex h-dvh flex-col'>
      <header className='flex items-center gap-2 border-b px-6 py-3'>
        <h1 className='flex-1 text-xl font-semibold'>
          {strings.projects.title}
        </h1>
        <Link to='/compress' className={buttonVariants({ variant: 'outline' })}>
          {strings.compress.open}
        </Link>
        <BrandKitsButton />
        <ImportProjectButton />
        <ReceiveFromPhoneButton />
        {projects.length > 0 && <NewProjectButton />}
        <ConnectAgentButton />
        <LanguageMenu />
        <ThemeMenu />
        <HelpDialog />
        <AboutDialog />
      </header>
      <TemplatesSection />
      <FileDropZone
        label={strings.archive.dropTitle}
        onDropFiles={(files) => {
          files
            .filter(isProjectArchive)
            .forEach((file) => void importWithProgress(file))
          const media = files.filter((file) => !isProjectArchive(file))
          if (media.length > 0) void create(media)
        }}
        className='flex min-h-0 flex-1 flex-col'
      >
        {projects.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant='icon'>
                <MovieIcon />
              </EmptyMedia>
              <EmptyTitle>{strings.projects.emptyTitle}</EmptyTitle>
              <EmptyDescription>{strings.web.emptyBody}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <NewProjectButton />
            </EmptyContent>
          </Empty>
        ) : (
          <>
            <ProjectsToolbar
              query={query}
              onQueryChange={setQuery}
              sort={sort}
              onSortChange={setSort}
            />
            {visible.length === 0 ? (
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant='icon'>
                    <SearchOffIcon />
                  </EmptyMedia>
                  <EmptyTitle>
                    {strings.projects.noResults(query.trim())}
                  </EmptyTitle>
                </EmptyHeader>
              </Empty>
            ) : (
              <ProjectDialogsProvider>
                <ProjectGrid projects={visible} />
              </ProjectDialogsProvider>
            )}
          </>
        )}
      </FileDropZone>
    </div>
  )
}
