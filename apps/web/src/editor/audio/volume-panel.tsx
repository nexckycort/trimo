import { type Project, setClipVolume } from '@trimo/core'
import VolumeOffIcon from '~icons/material-symbols/volume-off'
import VolumeUpIcon from '~icons/material-symbols/volume-up'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { edit, previewEdit } from '../editor-store'
import { LiveSlider } from '../tools/live-slider'
import { useSelectedClip } from '../tools/tool-hooks'

export function VolumePanel() {
  const clip = useSelectedClip()
  if (!clip) return null
  const change = (volume: number) => (project: Project) =>
    setClipVolume(project, clip.id, volume)
  const muted = clip.volume === 0
  return (
    <div className='flex items-center gap-2'>
      <Button
        variant='ghost'
        size='icon'
        aria-label={muted ? strings.audio.unmute : strings.audio.mute}
        onClick={() => edit(change(muted ? 1 : 0))}
      >
        {muted ? <VolumeOffIcon /> : <VolumeUpIcon />}
      </Button>
      <div className='flex-1'>
        <LiveSlider
          label={strings.audio.clipVolume}
          value={clip.volume}
          min={0}
          max={1}
          step={0.01}
          format={formatPercent}
          onPreview={(volume) => previewEdit(change(volume))}
          onCommit={(volume) => edit(change(volume))}
        />
      </div>
    </div>
  )
}

const formatPercent = (value: number) => `${Math.round(value * 100)}%`
