import {
  clipDurationUs,
  MAX_FADE_US,
  setClipFades,
  US_PER_SECOND,
} from '@trimo/core'
import { strings } from '@/i18n/strings'
import { LiveSlider } from '../tools/live-slider'
import { useLiveSelectedClip, useSelectedClip } from '../tools/tool-hooks'

export function FadePanel() {
  const clip = useSelectedClip()
  const live = useLiveSelectedClip()
  if (!clip || !live) return null
  const maxSeconds =
    Math.min(MAX_FADE_US, clip.outUs - clip.inUs, clipDurationUs(clip)) /
    US_PER_SECOND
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
            step={0.1}
            format={formatSeconds}
            change={(project, seconds) =>
              setClipFades(project, clip.id, row.fades(seconds))
            }
          />
        </div>
      ))}
    </div>
  )
}

const formatSeconds = (seconds: number) => `${seconds.toFixed(1)} s`
