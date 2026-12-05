import { getRouteApi, Link } from '@tanstack/react-router'
import { lazy, Suspense } from 'react'
import ArrowBackIcon from '~icons/material-symbols/arrow-back'
import { buttonVariants } from '@/components/ui/button-variants'
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable'
import { ExportButton } from '@/export/export-button'
import { strings } from '@/i18n/strings'
import { AddMediaButton } from '@/media/add-media-button'
import { FileDropZone } from '@/media/file-drop-zone'
import { importMedia } from '@/media/import-media'
import type { OpenResult } from './editor-session'
import { useProject } from './editor-store'
import { ToolBar } from './tools/tool-bar'
import { ToolInspector } from './tools/tool-inspector'

const route = getRouteApi('/editor/$projectId')

const TimelineDemo = lazy(() => import('./timeline/timeline-demo'))

export function EditorPage() {
  const opened = route.useLoaderData()
  return (
    <div className='flex h-dvh flex-col'>
      <header className='flex h-12 shrink-0 items-center gap-2 border-b px-2'>
        <Link
          to='/'
          aria-label={strings.web.backToProjects}
          className={buttonVariants({ variant: 'ghost', size: 'icon' })}
        >
          <ArrowBackIcon />
        </Link>
        {opened === 'Ok' && (
          <>
            <ProjectName />
            <div className='ml-auto flex items-center gap-2 pr-2'>
              <AddMediaButton />
              <ExportButton />
            </div>
          </>
        )}
      </header>
      {opened === 'Ok' ? <EditorLayout /> : <OpenFailed result={opened} />}
    </div>
  )
}

function ProjectName() {
  const project = useProject()
  return (
    <h1 className='truncate text-sm font-medium'>
      {project.name || strings.web.untitled}
    </h1>
  )
}

const FAILURES = {
  Missing: strings.webProjects.projectMissing,
  Corrupt: strings.webProjects.projectCorrupt,
  FromNewerVersion: strings.webProjects.projectFromNewerVersion,
  OpenElsewhere: strings.webProjects.openElsewhere,
}

function OpenFailed({ result }: { result: Exclude<OpenResult, 'Ok'> }) {
  return (
    <p
      role='alert'
      className='m-auto max-w-sm text-center text-muted-foreground'
    >
      {FAILURES[result]}
    </p>
  )
}

function EditorLayout() {
  return (
    <FileDropZone
      label={strings.media.dropTitle}
      onDropFiles={(files) => void importMedia(files)}
      className='flex min-h-0 flex-1 flex-col'
    >
      <ResizablePanelGroup orientation='vertical' className='flex-1'>
        <ResizablePanel defaultSize='65%' minSize='30%'>
          <ResizablePanelGroup orientation='horizontal'>
            <ResizablePanel defaultSize='20%' minSize='12%'>
              <ToolBar />
            </ResizablePanel>
            <ResizableHandle />
            <ResizablePanel minSize='30%'>
              <section
                aria-label={strings.web.preview}
                className='flex h-full items-center justify-center p-6'
              >
                <div className='aspect-video max-h-full w-full max-w-4xl rounded-md bg-card' />
              </section>
            </ResizablePanel>
            <ResizableHandle />
            <ResizablePanel defaultSize='22%' minSize='15%'>
              <ToolInspector />
            </ResizablePanel>
          </ResizablePanelGroup>
        </ResizablePanel>
        <ResizableHandle />
        <ResizablePanel defaultSize='35%' minSize='15%'>
          {import.meta.env.VITE_TIMELINE_DEMO === 'true' ? (
            <section
              aria-label={strings.web.timeline}
              className='h-full bg-card'
            >
              <Suspense>
                <TimelineDemo />
              </Suspense>
            </section>
          ) : (
            <EditorArea label={strings.web.timeline} />
          )}
        </ResizablePanel>
      </ResizablePanelGroup>
    </FileDropZone>
  )
}

function EditorArea({ label }: { label: string }) {
  return (
    <section aria-label={label} className='h-full bg-card p-3'>
      <h2 className='text-xs font-medium text-muted-foreground'>{label}</h2>
    </section>
  )
}
