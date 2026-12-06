import { type Project, setAudioClipVolume, setClipVolume } from '@trimo/core'
import VolumeOffIcon from '~icons/material-symbols/volume-off'
import VolumeUpIcon from '~icons/material-symbols/volume-up'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { LiveSlider } from '../tools/live-slider'
import { useLiveSelectedClip } from '../tools/tool-hooks'
import { useLiveSelectedAudio } from './selection'

export function VolumePanel() {
  const clip = useLiveSelectedClip()
  if (!clip) return null
  return (
    <VolumeControl
      clip={clip}
      label={strings.audio.clipVolume}
      change={setClipVolume}
    />
  )
}

export function AudioVolumePanel() {
  const clip = useLiveSelectedAudio()
  if (!clip) return null
  return (
    <VolumeControl
      clip={clip}
      label={strings.audio.musicVolume}
      change={setAudioClipVolume}
    />
  )
}

function VolumeControl({
  clip,
  label,
  change,
}: {
  clip: { id: string; volume: number }
  label: string
  change: (project: Project, id: string, volume: number) => Project
}) {
  const muted = clip.volume === 0
  return (
    <div className='flex items-center gap-2'>
      <Button
        variant='ghost'
        size='icon'
        aria-label={muted ? strings.audio.unmute : strings.audio.mute}
        onClick={() =>
          edit((project) => change(project, clip.id, muted ? 1 : 0))
        }
      >
        {muted ? <VolumeOffIcon /> : <VolumeUpIcon />}
      </Button>
      <div className='flex-1'>
        <LiveSlider
          label={label}
          value={clip.volume}
          min={0}
          max={1}
          step={0.01}
          format={formatPercent}
          change={(project, volume) => change(project, clip.id, volume)}
        />
      </div>
    </div>
  )
}

const formatPercent = (value: number) => `${Math.round(value * 100)}%`
