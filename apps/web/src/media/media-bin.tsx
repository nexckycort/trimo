import { useSelector } from '@tanstack/react-store'
import { type Asset, removeAssets } from '@trimo/core'
import { useEffect, useMemo, useState } from 'react'
import AddIcon from '~icons/material-symbols/add'
import CloseIcon from '~icons/material-symbols/close'
import MusicIcon from '~icons/material-symbols/music-note'
import PlayIcon from '~icons/material-symbols/play-arrow'
import { Button } from '@/components/ui/button'
import { edit, useLiveProject } from '@/editor/editor-store'
import { sourceStore, toggleSource } from '@/editor/source-monitor'
import { strings } from '@/i18n/strings'
import { cn } from '@/lib/utils'
import { reportError } from '@/nexo/nexo'
import { afterProjectClose } from '@/projects/project-lock'
import { deleteUnreferencedMedia } from '@/projects/project-storage'
import { addFromBin, binAssets } from './bin'
import { binThumbnail } from './bin-thumbnail'

const ASSET_DROP = 'application/trimo-asset'

export function MediaBin() {
  const project = useLiveProject()
  const assets = useMemo(() => binAssets(project), [project])
  if (assets.length === 0) return null
  return (
    <div className='flex items-center gap-2 border-b px-2 py-1.5'>
      <span className='shrink-0 text-xs font-medium text-muted-foreground'>
        {strings.media.bin}
      </span>
      <ul className='flex min-w-0 flex-1 items-center gap-2 overflow-x-auto'>
        {assets.map((asset) => (
          <BinItem key={asset.id} asset={asset} projectId={project.id} />
        ))}
      </ul>
      <Button
        variant='ghost'
        size='sm'
        onClick={() => {
          const ids = assets.map((asset) => asset.id)
          edit((current) =>
            ids.reduce(
              (acc, id) => addFromBin(acc, id, crypto.randomUUID()),
              current
            )
          )
        }}
      >
        <AddIcon />
        {strings.media.addAll}
      </Button>
    </div>
  )
}

const durationLabel = (asset: Asset) => {
  if (asset.kind === 'image') return null
  const seconds = Math.round(asset.durationUs / 1_000_000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

const useThumbnail = (asset: Asset) => {
  const [thumb, setThumb] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    void binThumbnail(asset).then((url) => {
      if (active) setThumb(url)
    })
    return () => {
      active = false
    }
  }, [asset])
  return thumb
}

const BinItem = ({ asset, projectId }: { asset: Asset; projectId: string }) => {
  const thumbnail = useThumbnail(asset)
  const duration = durationLabel(asset)
  const previewed = useSelector(
    sourceStore,
    (state) => state.assetId === asset.id
  )
  return (
    <li
      draggable
      onDragStart={(event) => event.dataTransfer.setData(ASSET_DROP, asset.id)}
      data-testid='bin-item'
      title={asset.kind === 'audio' ? '' : `${asset.width}×${asset.height}`}
      className={cn(
        'group relative h-14 w-24 shrink-0 cursor-grab overflow-hidden rounded border bg-muted/40',
        previewed && 'ring-2 ring-tint'
      )}
    >
      <button
        type='button'
        aria-label={strings.media.previewItem}
        aria-pressed={previewed}
        className='flex size-full cursor-pointer items-center justify-center outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset'
        onClick={() => toggleSource(asset.id)}
      >
        {thumbnail ? (
          <img
            src={thumbnail}
            alt=''
            draggable={false}
            className='size-full object-cover'
          />
        ) : asset.kind === 'audio' ? (
          <MusicIcon className='size-6 text-muted-foreground' />
        ) : null}
      </button>
      {duration ? (
        <span className='pointer-events-none absolute right-0 bottom-0 rounded bg-scrim px-1 text-[10px] text-media-foreground'>
          {duration}
        </span>
      ) : null}
      <div className='pointer-events-none absolute inset-0 hidden items-start justify-between bg-scrim p-0.5 group-hover:flex'>
        <PlayIcon className='absolute inset-0 m-auto size-6 text-media-foreground' />
        <Button
          variant='secondary'
          size='icon'
          aria-label={strings.media.addToTimeline}
          className='pointer-events-auto size-6 [&_svg]:size-4'
          onClick={() =>
            edit((current) =>
              addFromBin(current, asset.id, crypto.randomUUID())
            )
          }
        >
          <AddIcon />
        </Button>
        <Button
          variant='secondary'
          size='icon'
          aria-label={strings.media.removeFromBin}
          className='pointer-events-auto size-6 [&_svg]:size-4'
          onClick={() => {
            edit((current) => removeAssets(current, [asset.id]))
            void afterProjectClose(projectId, () =>
              deleteUnreferencedMedia([asset])
            ).catch((error: unknown) =>
              reportError(error, { area: 'bin-cleanup' })
            )
          }}
        >
          <CloseIcon />
        </Button>
      </div>
    </li>
  )
}
