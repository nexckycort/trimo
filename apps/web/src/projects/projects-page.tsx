import MovieIcon from '~icons/material-symbols/movie-outline'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { strings } from '@/i18n/strings'
import { LanguageMenu } from '@/settings/language-menu'
import { ThemeMenu } from '@/settings/theme-menu'
import { NewProjectButton } from './new-project-button'

export function ProjectsPage() {
  return (
    <div className='flex min-h-dvh flex-col'>
      <header className='flex items-center gap-2 border-b px-6 py-3'>
        <h1 className='flex-1 text-xl font-semibold'>
          {strings.projects.title}
        </h1>
        <LanguageMenu />
        <ThemeMenu />
      </header>
      <main className='flex flex-1'>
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
      </main>
    </div>
  )
}
