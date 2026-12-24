import {
  audioClipDurationUs,
  clipDurationUs,
  type Fades,
  MAX_FADE_US,
  type Project,
  setAudioClipFades,
  setClipFades,
  US_PER_SECOND,
} from '@trimo/core'
import { strings } from '@/i18n/strings'
import { LiveSlider } from '../tools/live-slider'
import { useLiveSelectedClip, useSelectedClip } from '../tools/tool-hooks'
import { useLiveSelectedAudio, useSelectedAudio } from './selection'

export function FadePanel() {
  const clip = useSelectedClip()
  const live = useLiveSelectedClip()
  if (!clip || !live) return null
  return (
    <FadeControls
      clip={clip}
      live={live}
      lengthUs={Math.min(clip.outUs - clip.inUs, clipDurationUs(clip))}
      change={setClipFades}
    />
  )
}

export function AudioFadePanel() {
  const clip = useSelectedAudio()
  const live = useLiveSelectedAudio()
  if (!clip || !live) return null
  return (
    <FadeControls
      clip={clip}
      live={live}
      lengthUs={audioClipDurationUs(clip)}
      change={setAudioClipFades}
    />
  )
}

function FadeControls({
  clip,
  live,
  lengthUs,
  change,
}: {
  clip: Fades & { id: string }
  live: Fades
  lengthUs: number
  change: (project: Project, id: string, fades: Fades) => Project
}) {
  const maxSeconds = Math.min(MAX_FADE_US, lengthUs) / US_PER_SECOND
  const short = maxSeconds < 1
  const rows = [
    {
      label: strings.audio.fadeIn,
      seconds: live.fadeInUs / US_PER_SECOND,
      fades: (seconds: number) => ({
        fadeInUs: Math.round(seconds * US_PER_SECOND),
        fadeOutUs: clip.fadeOutUs,
      }),
    },
    {
      label: strings.audio.fadeOut,
      seconds: live.fadeOutUs / US_PER_SECOND,
      fades: (seconds: number) => ({
        fadeInUs: clip.fadeInUs,
        fadeOutUs: Math.round(seconds * US_PER_SECOND),
      }),
    },
  ]
  return (
    <div className='flex flex-col gap-3'>
      {rows.map((row) => (
        <div key={row.label} className='flex flex-col gap-1.5'>
          <span className='text-xs font-medium text-muted-foreground'>
            {row.label}
          </span>
          <LiveSlider
            label={row.label}
            value={row.seconds}
            min={0}
            max={maxSeconds}
            step={short ? 0.05 : 0.1}
            format={short ? formatShortSeconds : formatSeconds}
            change={(project, seconds) =>
              change(project, clip.id, row.fades(seconds))
            }
          />
        </div>
      ))}
    </div>
  )
}

const formatSeconds = (seconds: number) => `${seconds.toFixed(1)} s`

const formatShortSeconds = (seconds: number) => `${seconds.toFixed(2)} s`
