import { getRouteApi, Link } from '@tanstack/react-router'
import { lazy, Suspense, useEffect } from 'react'
import ArrowBackIcon from '~icons/material-symbols/arrow-back'
import { AgentEditsMenu } from '@/agent/agent-edits-menu'
import { CopyAgentContext } from '@/agent/copy-agent-context'
import { FeedbackPanel } from '@/agent/iteration/feedback-panel'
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
import { SendToPhoneButton } from '@/project-io/transfer/send-to-phone-button'
import { SaveTemplateButton } from '@/templates/save-template-button'
import { useVoiceActivitySync } from './audio/use-voice-activity'
import { cancelDerivedJobs } from './derived-jobs'
import type { OpenResult } from './editor-session'
import { editorStore, useProject } from './editor-store'
import { EditorTimeline } from './editor-timeline'
import { CropBox } from './framing/crop-box'
import { MaskBox } from './look/mask-box'
import { Preview } from './preview'
import { TransformBox } from './preview/transform-box'
import { CameraRecorderDialog } from './record/camera-recorder'
import {
  cancelMotionAnalyses,
  ensureStabilization,
} from './stabilize/stabilize-store'
import { ToolBar } from './tools/tool-bar'
import { ToolInspector } from './tools/tool-inspector'
import { useTransportKeys } from './use-transport-keys'
import { VoiceOverPrompter } from './voice-over/voice-over-prompter'

const route = getRouteApi('/editor/$projectId')

const TimelineDemo = lazy(() => import('./timeline/timeline-demo'))

const readOpenProject = () => Promise.resolve(editorStore.state.history.present)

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
              <AgentEditsMenu />
              <CopyAgentContext />
              <SaveTemplateButton />
              <AddMediaButton />
              <SendToPhoneButton readProject={readOpenProject} />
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

export function OpenFailed({ result }: { result: Exclude<OpenResult, 'Ok'> }) {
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
  useTransportKeys()
  useVoiceActivitySync()
  useEffect(() => cancelDerivedJobs, [])
  useEffect(() => {
    ensureStabilization(editorStore.state.history.present)
    return cancelMotionAnalyses
  }, [])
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
              <Preview>
                <TransformBox />
                <CropBox />
                <MaskBox />
                <VoiceOverPrompter />
                <FeedbackPanel />
              </Preview>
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
            <EditorTimeline />
          )}
        </ResizablePanel>
      </ResizablePanelGroup>
      <CameraRecorderDialog />
    </FileDropZone>
  )
}
