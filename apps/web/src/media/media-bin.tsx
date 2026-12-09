import type { Asset } from '@trimo/core'
import { useEffect, useMemo, useState } from 'react'
import AddIcon from '~icons/material-symbols/add'
import CloseIcon from '~icons/material-symbols/close'
import MusicIcon from '~icons/material-symbols/music-note'
import { Button } from '@/components/ui/button'
import { edit, useLiveProject } from '@/editor/editor-store'
import { strings } from '@/i18n/strings'
import { deleteAssetsMedia } from '@/projects/project-storage'
import { addFromBin, binAssets, removeFromBin } from './bin'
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
  return (
    <li
      draggable
      onDragStart={(event) => event.dataTransfer.setData(ASSET_DROP, asset.id)}
      data-testid='bin-item'
      title={asset.kind === 'audio' ? '' : `${asset.width}×${asset.height}`}
      className='group relative flex h-14 w-24 shrink-0 cursor-grab items-center justify-center overflow-hidden rounded border bg-muted/40'
    >
      {thumbnail ? (
        <img src={thumbnail} alt='' className='size-full object-cover' />
      ) : asset.kind === 'audio' ? (
        <MusicIcon className='size-6 text-muted-foreground' />
      ) : null}
      {duration ? (
        <span className='absolute right-0 bottom-0 rounded bg-scrim px-1 text-[10px] text-media-foreground'>
          {duration}
        </span>
      ) : null}
      <div className='absolute inset-0 hidden items-center justify-center gap-1 bg-scrim group-hover:flex'>
        <Button
          variant='secondary'
          size='icon'
          aria-label={strings.media.addToTimeline}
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
          onClick={() => {
            edit((current) => removeFromBin(current, [asset.id]))
            void deleteAssetsMedia(projectId, [asset])
          }}
        >
          <CloseIcon />
        </Button>
      </div>
    </li>
  )
}
