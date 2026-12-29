import { useSelector } from '@tanstack/react-store'
import { type ExportSettings, exportKind, projectDurationUs } from '@trimo/core'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogTrigger } from '@/components/ui/dialog'
import { editorStore } from '@/editor/editor-store'
import { blockPlayback } from '@/editor/playback'
import { strings } from '@/i18n/strings'
import { reportError } from '@/nexo/nexo'
import { ExportDialog } from './export-dialog'
import { type ExportResult, runExport, saveExport } from './export-job'
import { ExportMeter, ExportProgress } from './export-progress'
import { supportedAudio } from './export-settings'
import { beginExport } from './export-status'
import {
  PendingStabilizationDialog,
  WaitingForStabilization,
} from './stabilization-gate'
import { pendingCount, waitForStabilization } from './stabilization-wait'

type Phase =
  | { tag: 'settings' }
  | { tag: 'pending'; settings: ExportSettings; count: number }
  | { tag: 'waiting' }
  | { tag: 'running'; started: number; fraction: number; cancelling: boolean }
  | { tag: 'ready'; result: ExportResult; saving: boolean }

type Job = {
  abort: AbortController
  result?: ExportResult
  saving?: Promise<unknown>
}
const canExportProject = (state: typeof editorStore.state) =>
  projectDurationUs(state.history.present) > 0

export function ExportButton() {
  const canExport = useSelector(editorStore, canExportProject)
  const [phase, setPhase] = useState<Phase>()
  const job = useRef<Job>(null)
  const stopWaiting = useRef<(() => void) | undefined>(undefined)
  const exporting = phase?.tag === 'running'
  useEffect(() => {
    blockPlayback(exporting)
    return () => blockPlayback(false)
  }, [exporting])
  useEffect(
    () => () => {
      stopWaiting.current?.()
      const current = job.current
      job.current = null
      current?.abort.abort()
      const release = () => current?.result?.release().catch(() => undefined)
      void (current?.saving ?? Promise.resolve()).then(release, release)
    },
    []
  )

  const begin = (settings: ExportSettings) => {
    const count = ['audio', 'fcpxml'].includes(exportKind(settings))
      ? 0
      : pendingCount(editorStore.state.history.present)
    if (count === 0) {
      void start(settings)
      return
    }
    setPhase({ tag: 'pending', settings, count })
  }

  const wait = (settings: ExportSettings) => {
    setPhase({ tag: 'waiting' })
    stopWaiting.current = waitForStabilization(
      editorStore.state.history.present,
      () => {
        stopWaiting.current = undefined
        void start(settings)
      }
    )
  }

  const stopWaitingForStabilization = () => {
    stopWaiting.current?.()
    stopWaiting.current = undefined
    setPhase(undefined)
  }

  const start = async (settings: ExportSettings) => {
    const project = editorStore.state.history.present
    if (job.current || projectDurationUs(project) <= 0) return
    const current: Job = { abort: new AbortController() }
    job.current = current
    const finishExport = beginExport()
    setPhase({
      tag: 'running',
      started: performance.now(),
      fraction: 0,
      cancelling: false,
    })
    let lastProgress = 0
    let reached = 0
    try {
      const result = await runExport(
        project,
        settings,
        current.abort.signal,
        (fraction) => {
          reached = fraction
          const now = performance.now()
          if (fraction < 1 && now - lastProgress < 100) return
          lastProgress = now
          setPhase((active) =>
            active?.tag === 'running' ? { ...active, fraction } : active
          )
        }
      )
      if (current.abort.signal.aborted) {
        await result.release()
        if (job.current === current) setPhase(undefined)
        return
      }
      current.result = result
      setPhase({ tag: 'ready', result, saving: false })
    } catch (error) {
      if (job.current !== current) return
      if (!current.abort.signal.aborted) {
        reportError(
          error,
          { area: 'export', format: exportKind(settings) },
          {
            reached,
            durationUs: projectDurationUs(project),
            clipCount: project.clips.length,
          }
        )
        toast.error(strings.export.failed, {
          description: error instanceof Error ? error.message : undefined,
        })
      }
      setPhase(undefined)
    } finally {
      finishExport()
      if (job.current === current && !current.result) job.current = null
    }
  }

  const cancel = () => {
    const current = job.current
    if (!current || current.saving) return
    if (current.result) {
      void current.result.release().catch(() => undefined)
      job.current = null
      setPhase(undefined)
      return
    }
    current.abort.abort()
    setPhase((active) =>
      active?.tag === 'running' ? { ...active, cancelling: true } : active
    )
  }

  const save = async () => {
    const current = job.current
    if (phase?.tag !== 'ready' || !current || current.saving) return
    setPhase({ ...phase, saving: true })
    const saving = saveExport(phase.result).then(async (outcome) => {
      if (outcome === 'saved')
        await phase.result.release().catch(() => undefined)
      if (outcome !== 'cancelled') delete current.result
      return outcome
    })
    current.saving = saving
    try {
      const outcome = await saving
      if (job.current !== current) return
      if (outcome === 'cancelled') {
        setPhase(phase)
        return
      }
      job.current = null
      setPhase(undefined)
      toast.success(
        outcome === 'saved'
          ? strings.webExport.saved
          : strings.webExport.downloading
      )
    } catch {
      if (job.current !== current) return
      setPhase(phase)
      toast.error(strings.webExport.saveFailed)
    } finally {
      delete current.saving
    }
  }

  return (
    <>
      <Dialog
        open={phase?.tag === 'settings'}
        onOpenChange={(open) => {
          if (!open && phase?.tag === 'settings') setPhase(undefined)
          if (open && !phase && !job.current) setPhase({ tag: 'settings' })
        }}
      >
        <DialogTrigger asChild>
          <Button
            size='sm'
            className='aria-disabled:opacity-50'
            disabled={(!canExport && !phase) || phase?.tag === 'waiting'}
            onPointerEnter={() => void supportedAudio()}
            aria-disabled={
              phase?.tag === 'running' ||
              phase?.tag === 'ready' ||
              phase?.tag === 'waiting'
            }
          >
            {strings.export.title}
          </Button>
        </DialogTrigger>
        {phase?.tag === 'settings' ? (
          <ExportDialog onClose={() => setPhase(undefined)} onExport={begin} />
        ) : null}
      </Dialog>
      {phase?.tag === 'pending' ? (
        <PendingStabilizationDialog
          count={phase.count}
          onCancel={() =>
            setPhase((active) =>
              active?.tag === 'pending' ? undefined : active
            )
          }
          onExportAnyway={() => void start(phase.settings)}
          onWait={() => wait(phase.settings)}
        />
      ) : null}
      {phase?.tag === 'running' ||
      phase?.tag === 'ready' ||
      phase?.tag === 'waiting' ? (
        <section
          aria-label={strings.export.title}
          className='fixed right-4 bottom-4 z-40 grid w-80 max-w-[calc(100vw-2rem)] gap-3 rounded-lg border bg-popover p-4 text-popover-foreground shadow-lg'
        >
          {phase.tag === 'waiting' ? (
            <WaitingForStabilization onCancel={stopWaitingForStabilization} />
          ) : phase.tag === 'running' ? (
            <ExportProgress
              started={phase.started}
              fraction={phase.fraction}
              cancelling={phase.cancelling}
              onCancel={cancel}
            />
          ) : (
            <ExportReady
              result={phase.result}
              saving={phase.saving}
              onCancel={cancel}
              onSave={() => void save()}
            />
          )}
        </section>
      ) : null}
    </>
  )
}

function ExportReady(props: {
  result: ExportResult
  saving: boolean
  onCancel: () => void
  onSave: () => void
}) {
  const sidecars = props.result.sidecars ?? []
  return (
    <>
      <p role='status' className='font-medium'>
        {strings.webExport.ready}
      </p>
      <ExportMeter percent={100} />
      <p
        className='truncate text-sm text-muted-foreground'
        title={props.result.name}
      >
        {props.result.name}
      </p>
      {sidecars.length > 0 ? (
        <p className='truncate text-sm text-muted-foreground'>
          {sidecars.map((file) => file.name).join(', ')}
        </p>
      ) : null}
      <div className='flex justify-end gap-2'>
        <Button
          variant='outline'
          disabled={props.saving}
          onClick={props.onCancel}
        >
          {strings.webProjects.cancel}
        </Button>
        <Button disabled={props.saving} onClick={props.onSave}>
          {window.showSaveFilePicker
            ? strings.webExport.save
            : strings.webExport.download}
        </Button>
      </div>
    </>
  )
}
