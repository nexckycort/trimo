import { Link } from '@tanstack/react-router'
import { useSelector } from '@tanstack/react-store'
import { useEffect } from 'react'
import MovieIcon from '~icons/material-symbols/movie-outline'
import { buttonVariants } from '@/components/ui/button-variants'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { strings } from '@/i18n/strings'
import { FileDropZone } from '@/media/file-drop-zone'
import { refreshThumbnails } from '@/media/thumbnails'
import {
  importWithProgress,
  isProjectArchive,
} from '@/project-io/archive-toasts'
import { ImportProjectButton } from '@/project-io/import-project-button'
import { AboutDialog } from '@/settings/about-dialog'
import { LanguageMenu } from '@/settings/language-menu'
import { ThemeMenu } from '@/settings/theme-menu'
import { NewProjectButton, useCreateProject } from './new-project-button'
import { ProjectDialogsProvider } from './project-dialogs'
import { ProjectGrid } from './project-grid'
import { projectsStore } from './projects-store'

export function ProjectsPage() {
  const projects = useSelector(projectsStore, (state) => state.projects)
  const create = useCreateProject()
  useEffect(() => refreshThumbnails(projects), [projects])
  return (
    <div className='flex h-dvh flex-col'>
      <header className='flex items-center gap-2 border-b px-6 py-3'>
        <h1 className='flex-1 text-xl font-semibold'>
          {strings.projects.title}
        </h1>
        <Link to='/compress' className={buttonVariants({ variant: 'outline' })}>
          {strings.compress.open}
        </Link>
        <ImportProjectButton />
        {projects.length > 0 && <NewProjectButton />}
        <LanguageMenu />
        <ThemeMenu />
        <AboutDialog />
      </header>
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
          <ProjectDialogsProvider>
            <ProjectGrid projects={projects} />
          </ProjectDialogsProvider>
        )}
      </FileDropZone>
    </div>
  )
}
