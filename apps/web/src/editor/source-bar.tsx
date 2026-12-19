import { useSelector } from '@tanstack/react-store'
import type { Asset } from '@trimo/core'
import { useEffect, useRef } from 'react'
import AddIcon from '~icons/material-symbols/add'
import CloseIcon from '~icons/material-symbols/close'
import PauseIcon from '~icons/material-symbols/pause'
import PlayIcon from '~icons/material-symbols/play-arrow'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { addFromBin } from '@/media/bin'
import { sourceTimeline } from '@/media/source-preview'
import { edit, editorStore } from './editor-store'
import {
  closeSource,
  onSourceTime,
  seekSource,
  sourceStore,
  toggleSourcePlayback,
} from './source-monitor'
import { formatTimecode, frameOf } from './transport/timecode'

export function SourceBar({ assetId }: { assetId: string }) {
  const asset = useSelector(
    editorStore,
    (state) => state.history.present.assets[assetId]
  )
  const fps = useSelector(
    editorStore,
    (state) => state.history.present.canvas.fps
  )
  if (!asset) return null
  return (
    <div
      role='group'
      aria-label={strings.media.sourcePreview}
      className='flex h-11 shrink-0 items-center gap-3 px-3 text-sm tabular-nums'
    >
      <PlayButton />
      <Position asset={asset} fps={fps} />
      <Button
        variant='secondary'
        size='sm'
        onClick={() =>
          edit((current) => addFromBin(current, assetId, crypto.randomUUID()))
        }
      >
        <AddIcon />
        {strings.media.addToTimeline}
      </Button>
      <Button
        variant='ghost'
        size='icon'
        aria-label={strings.media.closePreview}
        aria-keyshortcuts='Escape'
        onClick={closeSource}
      >
        <CloseIcon />
      </Button>
    </div>
  )
}

function PlayButton() {
  const playing = useSelector(sourceStore, (state) => state.playing)
  return (
    <Button
      variant='ghost'
      size='icon'
      aria-label={playing ? strings.editor.pause : strings.editor.play}
      aria-keyshortcuts='Space'
      onClick={toggleSourcePlayback}
    >
      {playing ? <PauseIcon /> : <PlayIcon />}
    </Button>
  )
}

function Position({ asset, fps }: { asset: Asset; fps: number }) {
  const durationUs = sourceTimeline(asset, fps).durationUs
  const outputRef = useRef<HTMLOutputElement>(null)
  const sliderRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const output = outputRef.current!
    const slider = sliderRef.current!
    const shown = { frame: -1 }
    return onSourceTime((timeUs) => {
      slider.value = String(timeUs)
      const frame = frameOf(timeUs, fps)
      if (frame === shown.frame) return
      shown.frame = frame
      output.textContent = formatTimecode(timeUs, fps)
    })
  }, [fps])
  return (
    <>
      <output ref={outputRef} aria-label={strings.web.playhead} />
      <input
        ref={sliderRef}
        type='range'
        min={0}
        max={durationUs}
        defaultValue={0}
        aria-label={strings.media.sourcePosition}
        className='h-1 min-w-0 flex-1 cursor-pointer accent-primary'
        onChange={(event) => seekSource(event.target.valueAsNumber)}
      />
      <span className='text-muted-foreground' aria-label={strings.web.duration}>
        {formatTimecode(durationUs, fps)}
      </span>
    </>
  )
}
