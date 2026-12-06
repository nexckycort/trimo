import CloseIcon from '~icons/material-symbols/close'
import { Button } from '@/components/ui/button'
import { formatBytes } from '@/export/format-bytes'
import { strings } from '@/i18n/strings'
import type { BatchItem } from './compress-batch'
import { type SourceVideo, sourceKey } from './compress-job'

const copy = strings.webCompress

type Done<Result> = BatchItem<Result> & { tag: 'done' }

export function CompressQueue<Result>({
  sources,
  items,
  onCancel,
  onSave,
}: {
  sources: readonly SourceVideo[]
  items: readonly (BatchItem<Result> & { saved?: boolean })[]
  onCancel: (index: number) => void
  onSave: (index: number, item: Done<Result>) => void
}) {
  return (
    <ul aria-label={copy.queue} className='divide-y rounded-md border'>
      {items.map((item, index) => {
        const source = sources[index]
        if (!source) return null
        const name = source.file.name
        return (
          <li
            key={sourceKey(source)}
            className='flex items-center gap-3 px-3 py-2'
          >
            <div className='min-w-0 flex-1 space-y-1'>
              <p className='truncate text-sm font-medium' title={name}>
                {name}
              </p>
              <ItemStatus name={name} item={item} />
            </div>
            {item.tag === 'waiting' || item.tag === 'running' ? (
              <Button
                variant='ghost'
                size='icon'
                aria-label={copy.cancelOne(name)}
                onClick={() => onCancel(index)}
              >
                <CloseIcon />
              </Button>
            ) : null}
            {item.tag === 'done' && !item.saved ? (
              <Button
                size='sm'
                aria-label={copy.saveOne(name)}
                onClick={() => onSave(index, item)}
              >
                {strings.webExport.save}
              </Button>
            ) : null}
            {item.tag === 'done' && item.saved ? (
              <span className='text-sm text-muted-foreground'>
                {copy.savedOne}
              </span>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

function ItemStatus({
  name,
  item,
}: {
  name: string
  item: BatchItem<unknown>
}) {
  if (item.tag === 'running')
    return (
      <progress
        aria-label={name}
        max={100}
        value={Math.floor(item.fraction * 100)}
        className='h-1.5 w-full rounded-full accent-primary'
      />
    )
  const text =
    item.tag === 'done'
      ? strings.compress.result(
          formatBytes(item.beforeBytes),
          formatBytes(item.afterBytes)
        )
      : item.tag === 'waiting'
        ? copy.waiting
        : item.tag === 'cancelled'
          ? copy.cancelled
          : copy.failed
  return (
    <p
      className={
        item.tag === 'failed'
          ? 'text-sm text-destructive'
          : 'text-sm text-muted-foreground'
      }
    >
      {text}
    </p>
  )
}
