import { useSelector } from '@tanstack/react-store'
import { projectEndUs } from '@trimo/core'
import { useEffect, useRef } from 'react'
import FullscreenIcon from '~icons/material-symbols/fullscreen'
import FullscreenExitIcon from '~icons/material-symbols/fullscreen-exit'
import PauseIcon from '~icons/material-symbols/pause'
import PlayIcon from '~icons/material-symbols/play-arrow'
import RedoIcon from '~icons/material-symbols/redo'
import UndoIcon from '~icons/material-symbols/undo'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { LiveSpectrum } from './audio/live-spectrum'
import { canRedo, canUndo, editorStore } from './editor-store'
import { redoWithNotice, undoWithNotice } from './history-notice'
import {
  onPlayhead,
  playbackStore,
  seekPlayback,
  stepFrames,
  togglePlayback,
} from './playback'
import {
  togglePreviewFullscreen,
  usePreviewFullscreen,
} from './preview/fullscreen'
import { formatTimecode, frameOf } from './transport/timecode'

export function TransportBar() {
  const fullscreen = usePreviewFullscreen()
  const fps = useSelector(
    editorStore,
    (state) => state.history.present.canvas.fps
  )
  const durationUs = useSelector(editorStore, (state) =>
    projectEndUs(state.history.present)
  )
  return (
    <div className='flex h-11 shrink-0 items-center gap-3 px-3 text-sm tabular-nums'>
      <PlayButton />
      <Timecode fps={fps} />
      {fullscreen && <ScrubBar durationUs={durationUs} />}
      <span className='text-muted-foreground' aria-label={strings.web.duration}>
        {formatTimecode(durationUs, fps)}
      </span>
      <LiveSpectrum />
      <HistoryButtons />
    </div>
  )
}

function HistoryButtons() {
  const undoable = useSelector(editorStore, canUndo)
  const redoable = useSelector(editorStore, canRedo)
  return (
    <div className='ml-auto flex items-center'>
      <Button
        variant='ghost'
        size='icon'
        disabled={!undoable}
        aria-label={strings.editor.undo}
        aria-keyshortcuts='Control+Z Meta+Z'
        onClick={undoWithNotice}
      >
        <UndoIcon />
      </Button>
      <Button
        variant='ghost'
        size='icon'
        disabled={!redoable}
        aria-label={strings.editor.redo}
        aria-keyshortcuts='Control+Shift+Z Meta+Shift+Z Control+Y'
        onClick={redoWithNotice}
      >
        <RedoIcon />
      </Button>
      <FullscreenButton />
    </div>
  )
}

function FullscreenButton() {
  const fullscreen = usePreviewFullscreen()
  return (
    <Button
      variant='ghost'
      size='icon'
      aria-label={
        fullscreen ? strings.web.exitFullscreen : strings.web.fullscreen
      }
      aria-keyshortcuts='F'
      onClick={togglePreviewFullscreen}
    >
      {fullscreen ? <FullscreenExitIcon /> : <FullscreenIcon />}
    </Button>
  )
}

function PlayButton() {
  const playing = useSelector(playbackStore, (state) => state.playing)
  const blocked = useSelector(playbackStore, (state) => state.blocked)
  return (
    <Button
      variant='ghost'
      size='icon'
      disabled={blocked}
      aria-label={playing ? strings.editor.pause : strings.editor.play}
      onClick={togglePlayback}
    >
      {playing ? <PauseIcon /> : <PlayIcon />}
    </Button>
  )
}

function Timecode({ fps }: { fps: number }) {
  const ref = useRef<HTMLOutputElement>(null)
  useEffect(() => {
    const output = ref.current!
    const shown = { frame: -1 }
    return onPlayhead((timeUs) => {
      const frame = frameOf(timeUs, fps)
      if (frame === shown.frame) return
      shown.frame = frame
      output.textContent = formatTimecode(timeUs, fps)
    })
  }, [fps])
  return <output ref={ref} aria-label={strings.web.playhead} />
}

const ARROW_FRAMES: Record<string, 1 | -1 | undefined> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
}

function ScrubBar({ durationUs }: { durationUs: number }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const slider = ref.current!
    slider.max = String(durationUs)
    return onPlayhead((timeUs) => {
      slider.value = String(timeUs)
    })
  }, [durationUs])
  return (
    <input
      ref={ref}
      type='range'
      min={0}
      defaultValue={0}
      disabled={durationUs <= 0}
      aria-label={strings.editor.playbackPosition}
      className='h-1 min-w-0 flex-1 cursor-pointer accent-tint'
      onChange={(event) => seekPlayback(event.target.valueAsNumber)}
      onKeyDown={(event) => {
        const frames = ARROW_FRAMES[event.key]
        if (!frames) return
        event.preventDefault()
        stepFrames(frames)
      }}
    />
  )
}
