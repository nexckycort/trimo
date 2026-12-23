import {
  MAX_SPEED,
  MIN_SPEED,
  type Project,
  setAudioClipSpeed,
  setClipSpeed,
  SPEED_PRESETS,
} from '@trimo/core'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { useLiveSelectedAudio } from '../audio/selection'
import { edit } from '../editor-store'
import { LiveSlider } from '../tools/live-slider'
import { useLiveSelectedClip } from '../tools/tool-hooks'
import {
  formatSpeed,
  formatSpeedPosition,
  positionToSpeed,
  speedToPosition,
} from './speed-math'

export function ClipSpeedPanel() {
  const clip = useLiveSelectedClip()
  if (!clip) return null
  return (
    <SpeedControls
      speed={clip.speed}
      change={(project, speed) => setClipSpeed(project, clip.id, speed)}
    />
  )
}

export function AudioSpeedPanel() {
  const clip = useLiveSelectedAudio()
  if (!clip) return null
  return (
    <SpeedControls
      speed={clip.speed ?? 1}
      change={(project, speed) => setAudioClipSpeed(project, clip.id, speed)}
    />
  )
}

function SpeedControls({
  speed,
  change,
}: {
  speed: number
  change: (project: Project, speed: number) => Project
}) {
  const preset = SPEED_PRESETS.find((option) => option === speed)
  return (
    <div className='flex flex-col gap-4'>
      <ToggleGroup
        type='single'
        aria-label={strings.timing.presets}
        value={preset === undefined ? '' : String(preset)}
        onValueChange={(value) => {
          if (value) edit((project) => change(project, Number(value)))
        }}
        className='w-full'
      >
        {SPEED_PRESETS.map((option) => (
          <ToggleGroupItem key={option} value={String(option)}>
            {formatSpeed(option)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <LiveSlider
        label={strings.timing.speed}
        value={speedToPosition(speed)}
        min={speedToPosition(MIN_SPEED)}
        max={speedToPosition(MAX_SPEED)}
        step={0.005}
        format={formatSpeedPosition}
        change={(project, position) =>
          change(project, positionToSpeed(position))
        }
      />
    </div>
  )
}
