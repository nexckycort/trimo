import {
  fillSlot,
  formatSlotDuration,
  setClipVolume,
  setSlotStart,
  slotFit,
  slotStartRange,
  templateSlots,
} from '@trimo/core'
import { useState } from 'react'
import { toast } from 'sonner'
import ContentCutIcon from '~icons/material-symbols/content-cut'
import SwapHorizIcon from '~icons/material-symbols/swap-horiz'
import VolumeUpIcon from '~icons/material-symbols/volume-up'
import { Button } from '@/components/ui/button'
import {
  edit,
  editorStore,
  useLiveProject,
  useProject,
} from '@/editor/editor-store'
import { pausePlayback, seekPlayback } from '@/editor/playback'
import { LiveSlider } from '@/editor/tools/live-slider'
import { strings } from '@/i18n/strings'
import { cn } from '@/lib/utils'
import { copyMedia, pickFiles } from '@/media/import-media'
import { removeFile } from '@/storage/opfs'
import { SlotFrame } from './slot-frame'

type Panel = 'trim' | 'volume' | null

export function VideoTab() {
  const project = useProject()
  const live = useLiveProject()
  const slots = templateSlots(project)
  const [selected, setSelected] = useState(0)
  const [panel, setPanel] = useState<Panel>(null)
  const slot = slots[selected] ?? slots[0]
  const clip = live.clips.find((candidate) => candidate.id === slot?.clipId)
  const range = clip ? slotStartRange(live, clip.id) : null

  const choose = (index: number) => {
    setSelected(index)
    const target = slots[index]
    if (target) seekPlayback(target.startUs)
  }

  const replace = async () => {
    if (!slot) return
    pausePlayback()
    const [asset] = await copyMedia(
      await pickFiles({ multiple: false, accept: 'video/*,image/*' })
    )
    if (!asset) return
    if (
      slotFit(editorStore.state.history.present, slot.clipId, asset) !== 'fits'
    ) {
      await removeFile(asset.uri)
      toast.error(
        strings.templates.tooShort(formatSlotDuration(slot.durationUs))
      )
      return
    }
    edit((current) => fillSlot(current, slot.clipId, asset))
    seekPlayback(slot.startUs)
  }

  const toggle = (next: Exclude<Panel, null>) =>
    setPanel((current) => (current === next ? null : next))

  return (
    <div className='flex flex-col gap-4'>
      <ul
        aria-label={strings.webTemplates.slotsLabel}
        className='grid grid-cols-2 gap-3 p-1'
      >
        {slots.map((item, index) => (
          <li key={item.clipId}>
            <button
              type='button'
              aria-label={strings.templates.slot(
                index + 1,
                formatSlotDuration(item.durationUs)
              )}
              aria-pressed={index === selected}
              onClick={() => choose(index)}
              className={cn(
                'relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg border-2 border-transparent bg-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                index === selected && 'border-primary'
              )}
            >
              <SlotFrame
                asset={project.assets[item.assetId]}
                atUs={
                  project.clips.find((c) => c.id === item.clipId)?.inUs ?? 0
                }
              />
              <span className='absolute bottom-1 left-1 rounded bg-media-scrim px-1 text-xs text-media-foreground tabular-nums'>
                {`${index + 1} · ${formatSlotDuration(item.durationUs)}`}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {clip && panel === 'trim' && !range?.maxInUs && (
        <p className='text-center text-sm text-muted-foreground'>
          {strings.templates.trimPhoto}
        </p>
      )}
      {clip && panel === 'trim' && range && range.maxInUs > 0 && (
        <LiveSlider
          label={strings.templates.trimTitle}
          value={range.inUs / 1_000_000}
          min={0}
          max={range.maxInUs / 1_000_000}
          step={0.1}
          format={formatSeconds}
          change={(current, seconds) =>
            setSlotStart(current, clip.id, Math.round(seconds * 1_000_000))
          }
        />
      )}
      {clip && panel === 'volume' && (
        <LiveSlider
          label={strings.audio.clipVolume}
          value={clip.volume}
          min={0}
          max={1}
          step={0.01}
          format={formatPercent}
          change={(current, volume) => setClipVolume(current, clip.id, volume)}
        />
      )}
      <div className='flex flex-wrap justify-center gap-2'>
        <Button variant='ghost' size='sm' onClick={() => void replace()}>
          <SwapHorizIcon />
          {strings.timing.replace}
        </Button>
        <Button
          variant={panel === 'trim' ? 'secondary' : 'ghost'}
          size='sm'
          aria-expanded={panel === 'trim'}
          onClick={() => toggle('trim')}
        >
          <ContentCutIcon />
          {strings.templates.trim}
        </Button>
        <Button
          variant={panel === 'volume' ? 'secondary' : 'ghost'}
          size='sm'
          aria-expanded={panel === 'volume'}
          onClick={() => toggle('volume')}
        >
          <VolumeUpIcon />
          {strings.audio.volume}
        </Button>
      </div>
    </div>
  )
}

const formatSeconds = (seconds: number) => `${seconds.toFixed(1)}s`
const formatPercent = (value: number) => `${Math.round(value * 100)}%`
