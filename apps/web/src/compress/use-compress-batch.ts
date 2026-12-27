import type { CompressTarget } from '@trimo/core'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { type ExportResult, saveExport } from '@/export/export-job'
import { strings } from '@/i18n/strings'
import { reportError } from '@/nexo/nexo'
import { type BatchItem, isSettled } from './compress-batch'
import { compressVideo, type SourceVideo } from './compress-job'

export type CompressItem = BatchItem<ExportResult> & { saved?: boolean }

type Job = {
  active: boolean
  controllers: AbortController[]
  results: ExportResult[]
}

export const useCompressBatch = () => {
  const [items, setItems] = useState<readonly CompressItem[] | null>(null)
  const job = useRef<Job>({ active: true, controllers: [], results: [] })
  const running = items !== null && !items.every(isSettled)

  useEffect(() => {
    const current = job.current
    current.active = true
    return () => {
      current.active = false
      current.controllers.forEach((controller) => controller.abort())
      releaseResults(current)
    }
  }, [])

  const update = (index: number, item: CompressItem) =>
    setItems((current) => current?.with(index, item) ?? current)

  const compressOne = async (
    source: SourceVideo,
    index: number,
    target: CompressTarget
  ) => {
    const current = job.current
    const signal = current.controllers[index]?.signal
    if (!signal || signal.aborted) return
    update(index, { tag: 'running', fraction: 0 })
    const result = await compressVideo(source, target, signal, (fraction) => {
      if (current.active && !signal.aborted)
        update(index, { tag: 'running', fraction })
    }).catch((error: unknown) => {
      if (!signal.aborted) reportError(error, { area: 'compress' })
      return null
    })
    if (!current.active || signal.aborted) {
      if (result) await result.release().catch(() => undefined)
      if (current.active) update(index, { tag: 'cancelled' })
      return
    }
    if (!result) {
      update(index, { tag: 'failed' })
      return
    }
    current.results.push(result)
    update(index, {
      tag: 'done',
      result,
      beforeBytes: source.bytes,
      afterBytes: result.file.size,
    })
  }

  const start = async (
    sources: readonly SourceVideo[],
    target: CompressTarget
  ) => {
    if (running) return
    releaseResults(job.current)
    job.current.controllers = sources.map(() => new AbortController())
    setItems(sources.map(() => ({ tag: 'waiting' })))
    await sources.reduce(
      (previous, source, index) =>
        previous.then(() => compressOne(source, index, target)),
      Promise.resolve()
    )
  }

  const cancel = (index: number) => {
    job.current.controllers[index]?.abort()
    setItems(
      (current) =>
        current?.map((item, at) =>
          at === index && item.tag === 'waiting' ? { tag: 'cancelled' } : item
        ) ?? current
    )
  }

  const save = async (index: number, item: CompressItem & { tag: 'done' }) => {
    const saved = await saveExport(item.result).catch(() => {
      toast.error(strings.webExport.saveFailed)
      return 'cancelled'
    })
    if (saved === 'cancelled' || !job.current.active) return
    toast.success(
      saved === 'saved'
        ? strings.webExport.saved
        : strings.webExport.downloading
    )
    update(index, { ...item, saved: true })
  }

  const clear = () => {
    job.current.controllers.forEach((controller) => controller.abort())
    releaseResults(job.current)
    setItems(null)
  }

  return {
    items,
    running,
    start,
    cancel,
    cancelAll: () =>
      job.current.controllers.forEach((_, index) => cancel(index)),
    save,
    clear,
  }
}

const releaseResults = (job: Job) => {
  const results = job.results
  job.results = []
  results.forEach((result) => void result.release().catch(() => undefined))
}
