import { Link } from '@tanstack/react-router'
import { Activity, useState } from 'react'
import ArrowBackIcon from '~icons/material-symbols/arrow-back'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { ExportMeter } from '@/export/export-progress'
import { formatBytes } from '@/export/format-bytes'
import { strings } from '@/i18n/strings'
import { pickFiles } from '@/media/import-media'
import { batchBytes, batchFraction, batchPosition } from './compress-batch'
import { readVideo, type SourceVideo, sourceKey } from './compress-job'
import { CompressOptions } from './compress-options'
import { CompressQueue } from './compress-queue'
import { type CompressItem, useCompressBatch } from './use-compress-batch'

const copy = strings.compress

export function CompressPage() {
  const batch = useCompressBatch()
  const selection = useVideoSelection(batch.clear)
  const sources = selection.sources
  const items = batch.items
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
        {batch.running ? null : (
          <Button
            variant='outline'
            disabled={selection.loading}
            onClick={() => void selection.choose()}
          >
            {strings.webCompress.choose}
          </Button>
        )}
        {selection.loading ? (
          <p role='status'>{strings.common.loading}</p>
        ) : null}
        {selection.unreadable.length > 0 ? (
          <p role='alert' className='text-destructive'>
            {strings.media.unsupported(selection.unreadable.join(', '))}
          </p>
        ) : null}
        {sources.length > 0 ? (
          <Activity
            mode={batch.running || selection.loading ? 'hidden' : 'visible'}
          >
            <CompressOptions
              key={sources.map(sourceKey).join('|')}
              sources={sources}
              onStart={(target) => void batch.start(sources, target)}
            />
          </Activity>
        ) : null}
        {items && batch.running ? (
          <BatchProgress
            items={items}
            single={sources.length === 1}
            onCancel={batch.cancelAll}
          />
        ) : null}
        {items && !batch.running ? <BatchTotals items={items} /> : null}
        {items ? (
          <CompressQueue
            sources={sources}
            items={items}
            onCancel={batch.cancel}
            onSave={(index, item) => void batch.save(index, item)}
          />
        ) : null}
      </section>
    </main>
  )
}

function BatchProgress({
  items,
  single,
  onCancel,
}: {
  items: readonly CompressItem[]
  single: boolean
  onCancel: () => void
}) {
  const percent = Math.floor(batchFraction(items) * 100)
  return (
    <div className='space-y-3'>
      <p role='status'>
        {copy.progress(batchPosition(items), items.length)(percent)}
      </p>
      <ExportMeter percent={percent} />
      <Button variant='outline' onClick={onCancel}>
        {single ? strings.common.cancel : strings.webCompress.cancelAll}
      </Button>
    </div>
  )
}

function BatchTotals({ items }: { items: readonly CompressItem[] }) {
  const totals = batchBytes(items)
  if (totals.before === 0) return null
  return (
    <p role='status' className='font-medium'>
      {copy.result(formatBytes(totals.before), formatBytes(totals.after))}
    </p>
  )
}

function useVideoSelection(onChange: () => void) {
  const [sources, setSources] = useState<readonly SourceVideo[]>([])
  const [loading, setLoading] = useState(false)
  const [unreadable, setUnreadable] = useState<readonly string[]>([])

  const choose = async () => {
    const files = await pickFiles({ multiple: true, accept: 'video/*' })
    if (files.length === 0) return
    setLoading(true)
    const read = await Promise.all(
      files.map((file) => readVideo(file).catch(() => null))
    ).finally(() => setLoading(false))
    onChange()
    const videos = read.filter((video) => video !== null)
    setSources(
      videos.filter(
        (video, index) =>
          videos.findIndex((other) => sourceKey(other) === sourceKey(video)) ===
          index
      )
    )
    setUnreadable(
      files.filter((_, index) => !read[index]).map((file) => file.name)
    )
  }

  return { sources, loading, unreadable, choose }
}
