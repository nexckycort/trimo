import { Link } from '@tanstack/react-router'
import type { CompressTarget } from '@trimo/core'
import { Activity, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import ArrowBackIcon from '~icons/material-symbols/arrow-back'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { type ExportResult, saveExport } from '@/export/export-job'
import { ExportMeter } from '@/export/export-progress'
import { formatBytes } from '@/export/format-bytes'
import { strings } from '@/i18n/strings'
import { pickFiles } from '@/media/import-media'
import { compressVideo, readVideo, type SourceVideo } from './compress-job'
import { CompressOptions } from './compress-options'

const copy = strings.compress

type Phase =
  | { tag: 'idle' }
  | { tag: 'loading' }
  | { tag: 'running'; fraction: number }
  | { tag: 'done'; result: ExportResult }
  | { tag: 'failed'; message: string }

export function CompressPage() {
  const [source, setSource] = useState<SourceVideo | null>(null)
  const [phase, setPhase] = useState<Phase>({ tag: 'idle' })
  const current = useRef({
    active: true,
    controller: null as AbortController | null,
    result: null as ExportResult | null,
  })

  useEffect(() => {
    const job = current.current
    job.active = true
    return () => {
      job.active = false
      job.controller?.abort()
      releaseResult(job)
    }
  }, [])

  const choose = async () => {
    const [file] = await pickFiles({ multiple: false, accept: 'video/*' })
    if (!file || !current.current.active) return
    setPhase({ tag: 'loading' })
    const video = await readVideo(file).catch(() => null)
    if (!current.current.active) return
    if (!video) {
      setPhase({ tag: 'failed', message: strings.media.unsupported(file.name) })
      return
    }
    releaseResult(current.current)
    setSource(video)
    setPhase({ tag: 'idle' })
  }

  const start = async (target: CompressTarget) => {
    if (!source || current.current.controller) return
    const controller = new AbortController()
    const job = current.current
    job.controller = controller
    setPhase({ tag: 'running', fraction: 0 })
    const result = await compressVideo(
      source,
      target,
      controller.signal,
      (fraction) => {
        if (job.active && !controller.signal.aborted)
          setPhase({ tag: 'running', fraction })
      }
    ).catch(() => null)
    job.controller = null
    if (!job.active || controller.signal.aborted) {
      if (result) await result.release().catch(() => undefined)
      if (job.active) setPhase({ tag: 'idle' })
      return
    }
    if (!result) {
      setPhase({ tag: 'failed', message: copy.failed })
      return
    }
    job.result = result
    setPhase({ tag: 'done', result })
  }

  const save = async (result: ExportResult) => {
    const saved = await saveExport(result).catch(() => {
      toast.error(strings.webExport.saveFailed)
      return 'cancelled'
    })
    if (saved === 'cancelled' || !current.current.active) return
    toast.success(
      saved === 'saved'
        ? strings.webExport.saved
        : strings.webExport.downloading
    )
    if (saved === 'saved') releaseResult(current.current)
    current.current.result = null
    setPhase({ tag: 'idle' })
  }

  return (
    <main className='mx-auto max-w-xl space-y-6 px-5 py-8'>
      <header className='flex items-center gap-3'>
        <Link
          to='/'
          aria-label={strings.web.backToProjects}
          className={buttonVariants({ variant: 'ghost', size: 'icon' })}
        >
          <ArrowBackIcon />
        </Link>
        <h1 className='text-xl font-semibold'>{copy.title}</h1>
      </header>
      <section className='space-y-4 rounded-lg border bg-card p-5'>
        {phase.tag !== 'running' ? (
          <Button
            variant='outline'
            disabled={phase.tag === 'loading'}
            onClick={() => void choose()}
          >
            {strings.webCompress.choose}
          </Button>
        ) : null}
        {source ? (
          <p className='truncate text-sm' title={source.file.name}>
            {source.file.name}
          </p>
        ) : null}
        {phase.tag === 'loading' ? (
          <p role='status'>{strings.common.loading}</p>
        ) : null}
        {phase.tag === 'failed' ? (
          <p role='alert' className='text-destructive'>
            {phase.message}
          </p>
        ) : null}
        {source ? (
          <Activity
            mode={
              phase.tag === 'idle' || phase.tag === 'failed'
                ? 'visible'
                : 'hidden'
            }
          >
            <CompressOptions
              key={source.file.name + source.file.lastModified}
              source={source}
              onStart={(target) => void start(target)}
            />
          </Activity>
        ) : null}
        {phase.tag === 'running' ? (
          <div className='space-y-3'>
            <p role='status'>
              {copy.progress(1, 1)(Math.floor(phase.fraction * 100))}
            </p>
            <ExportMeter percent={Math.floor(phase.fraction * 100)} />
            <Button
              variant='outline'
              onClick={() => current.current.controller?.abort()}
            >
              {strings.common.cancel}
            </Button>
          </div>
        ) : null}
        {phase.tag === 'done' && source ? (
          <>
            <p role='status'>
              {copy.result(
                formatBytes(source.bytes),
                formatBytes(phase.result.file.size)
              )}
            </p>
            <Button onClick={() => void save(phase.result)}>
              {strings.webExport.save}
            </Button>
          </>
        ) : null}
      </section>
    </main>
  )
}

function releaseResult(job: { result: ExportResult | null }) {
  const result = job.result
  job.result = null
  if (result) void result.release().catch(() => undefined)
}
