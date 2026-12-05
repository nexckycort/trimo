import {
  type Fades,
  MAX_FADE_US,
  type Project,
  setClipFades,
  US_PER_SECOND,
} from '@trimo/core'
import { strings } from '@/i18n/strings'
import { edit, previewEdit } from '../editor-store'
import { LiveSlider } from '../tools/live-slider'
import { useSelectedClip } from '../tools/tool-hooks'

export function FadePanel() {
  const clip = useSelectedClip()
  if (!clip) return null
  const maxSeconds =
    Math.min(MAX_FADE_US, clip.outUs - clip.inUs) / US_PER_SECOND
  const change = (fades: Fades) => (project: Project) =>
    setClipFades(project, clip.id, fades)
  const rows = [
    {
      label: strings.audio.fadeIn,
      seconds: clip.fadeInUs / US_PER_SECOND,
      fades: (seconds: number) => ({
        fadeInUs: Math.round(seconds * US_PER_SECOND),
        fadeOutUs: clip.fadeOutUs,
      }),
    },
    {
      label: strings.audio.fadeOut,
      seconds: clip.fadeOutUs / US_PER_SECOND,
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
            onPreview={(seconds) => previewEdit(change(row.fades(seconds)))}
            onCommit={(seconds) => edit(change(row.fades(seconds)))}
          />
        </div>
      ))}
    </div>
  )
}

const formatSeconds = (seconds: number) => `${seconds.toFixed(1)} s`
