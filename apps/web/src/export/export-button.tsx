import { useSelector } from '@tanstack/react-store'
import { type ExportSettings, projectDurationUs } from '@trimo/core'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { editorStore } from '@/editor/editor-store'
import { strings } from '@/i18n/strings'
import { ExportDialog } from './export-dialog'
import { type ExportResult, runExport, saveExport } from './export-job'
import { ExportMeter, ExportProgress } from './export-progress'

type Phase =
  | { tag: 'settings' }
  | { tag: 'running'; started: number; fraction: number; cancelling: boolean }
  | { tag: 'ready'; result: ExportResult; saving: boolean }

type Job = {
  abort: AbortController
  result?: ExportResult
  saving?: Promise<unknown>
}
const canExportProject = (state: typeof editorStore.state) =>
  projectDurationUs(state.history.present) > 0

export function ExportButton({
  onExportingChange,
}: {
  onExportingChange?: (active: boolean) => void
}) {
  const canExport = useSelector(editorStore, canExportProject)
  const [phase, setPhase] = useState<Phase>()
  const job = useRef<Job>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(
    () => () => {
      const current = job.current
      job.current = null
      current?.abort.abort()
      const release = () => current?.result?.release().catch(() => undefined)
      if (current?.saving) void current.saving.then(release, release)
      else void release()
    },
    []
  )

  const start = async (settings: ExportSettings) => {
    const project = editorStore.state.history.present
    if (job.current || projectDurationUs(project) <= 0) return
    const current: Job = { abort: new AbortController() }
    job.current = current
    setPhase({
      tag: 'running',
      started: performance.now(),
      fraction: 0,
      cancelling: false,
    })
    let lastProgress = 0
    try {
      onExportingChange?.(true)
      const result = await runExport(
        project,
        settings,
        current.abort.signal,
        (fraction) => {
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
    } catch {
      if (job.current !== current) return
      if (!current.abort.signal.aborted) toast.error(strings.export.failed)
      setPhase(undefined)
    } finally {
      if (job.current === current && !current.result) job.current = null
      onExportingChange?.(false)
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
      if (outcome === 'saved') await phase.result.release()
      if (outcome !== 'cancelled') delete current.result
      return outcome
    })
    current.saving = saving
    try {
      const outcome = await saving
      if (job.current !== current) return
      if (outcome === 'cancelled') setPhase(phase)
      else {
        job.current = null
        setPhase(undefined)
        toast.success(
          outcome === 'saved'
            ? strings.webExport.saved
            : strings.webExport.downloading
        )
      }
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
      <Button
        ref={trigger}
        size='sm'
        className='aria-disabled:opacity-50'
        disabled={!canExport && !phase}
        aria-disabled={phase?.tag === 'running' || phase?.tag === 'ready'}
        onClick={() => {
          if (!job.current) setPhase({ tag: 'settings' })
        }}
      >
        {strings.export.title}
      </Button>
      <Dialog
        open={phase?.tag === 'settings'}
        onOpenChange={(open) => {
          if (!open) setPhase(undefined)
        }}
      >
        {phase?.tag === 'settings' ? (
          <ExportDialog
            content={{
              onCloseAutoFocus: (event) => {
                event.preventDefault()
                trigger.current?.focus()
              },
            }}
            onClose={() => setPhase(undefined)}
            onExport={(settings) => void start(settings)}
          />
        ) : null}
      </Dialog>
      {phase?.tag === 'running' || phase?.tag === 'ready' ? (
        <section
          aria-label={strings.export.title}
          className='fixed right-4 bottom-4 z-40 grid w-80 max-w-[calc(100vw-2rem)] gap-3 rounded-lg border bg-popover p-4 text-popover-foreground shadow-lg'
        >
          {phase.tag === 'running' ? (
            <ExportProgress
              started={phase.started}
              fraction={phase.fraction}
              cancelling={phase.cancelling}
              onCancel={cancel}
            />
          ) : (
            <>
              <p role='status' className='font-medium'>
                {strings.webExport.ready}
              </p>
              <ExportMeter percent={100} />
              <p
                className='truncate text-sm text-muted-foreground'
                title={phase.result.name}
              >
                {phase.result.name}
              </p>
              <div className='flex justify-end gap-2'>
                <Button
                  variant='outline'
                  disabled={phase.saving}
                  onClick={cancel}
                >
                  {strings.webProjects.cancel}
                </Button>
                <Button disabled={phase.saving} onClick={() => void save()}>
                  {window.showSaveFilePicker
                    ? strings.webExport.save
                    : strings.webExport.download}
                </Button>
              </div>
            </>
          )}
        </section>
      ) : null}
    </>
  )
}
