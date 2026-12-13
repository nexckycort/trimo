import { getRouteApi, Link } from '@tanstack/react-router'
import type { Template } from '@trimo/core'
import { useEffect } from 'react'
import ArrowBackIcon from '~icons/material-symbols/arrow-back'
import { buttonVariants } from '@/components/ui/button-variants'
import { cancelDerivedJobs } from '@/editor/derived-jobs'
import { OpenFailed } from '@/editor/editor-page'
import { editorStore, useProject } from '@/editor/editor-store'
import { Preview } from '@/editor/preview'
import {
  cancelMotionAnalyses,
  ensureStabilization,
} from '@/editor/stabilize/stabilize-store'
import { useTransportKeys } from '@/editor/use-transport-keys'
import { ExportButton } from '@/export/export-button'
import { strings } from '@/i18n/strings'
import { TemplateTabs } from './template-tabs'

const route = getRouteApi('/template-editor/$projectId')

export function TemplateEditorPage() {
  const loaded = route.useLoaderData()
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
        {loaded.opened === 'Ok' && (
          <>
            <ProjectName />
            <div className='ml-auto flex items-center gap-2 pr-2'>
              <ExportButton />
            </div>
          </>
        )}
      </header>
      {loaded.opened === 'Ok' ? (
        <TemplateEditor template={loaded.template} />
      ) : (
        <OpenFailed result={loaded.opened} />
      )}
    </div>
  )
}

function ProjectName() {
  const project = useProject()
  return <h1 className='truncate text-sm font-medium'>{project.name}</h1>
}

function TemplateEditor({ template }: { template: Template | null }) {
  useTransportKeys({ timeline: false })
  useEffect(() => cancelDerivedJobs, [])
  useEffect(() => {
    ensureStabilization(editorStore.state.history.present)
    return cancelMotionAnalyses
  }, [])
  return (
    <main className='flex min-h-0 flex-1'>
      <div className='min-w-0 flex-1'>
        <Preview />
      </div>
      <TemplateTabs template={template} />
    </main>
  )
}
