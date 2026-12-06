import { useSelector } from '@tanstack/react-store'
import { projectDurationUs } from '@trimo/core'
import { useEffect, useRef } from 'react'
import PauseIcon from '~icons/material-symbols/pause'
import PlayIcon from '~icons/material-symbols/play-arrow'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { editorStore } from './editor-store'
import { onPlayhead, playbackStore, togglePlayback } from './playback'
import { formatTimecode } from './transport/timecode'

export function TransportBar() {
  const fps = useSelector(
    editorStore,
    (state) => state.history.present.canvas.fps
  )
  const durationUs = useSelector(editorStore, (state) =>
    projectDurationUs(state.history.present)
  )
  return (
    <div className='flex h-11 shrink-0 items-center gap-3 px-3 text-sm tabular-nums'>
      <PlayButton />
      <Timecode fps={fps} />
      <span className='text-muted-foreground' aria-label={strings.web.duration}>
        {formatTimecode(durationUs, fps)}
      </span>
    </div>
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
    return onPlayhead((timeUs) => {
      const text = formatTimecode(timeUs, fps)
      if (output.textContent !== text) output.textContent = text
    })
  }, [fps])
  return <output ref={ref} aria-label={strings.web.playhead} />
}
