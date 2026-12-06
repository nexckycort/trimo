import { MAX_SPEED, MIN_SPEED, setClipSpeed, SPEED_PRESETS } from '@trimo/core'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { LiveSlider } from '../tools/live-slider'
import { useLiveSelectedClip } from '../tools/tool-hooks'
import {
  formatSpeed,
  formatSpeedPosition,
  positionToSpeed,
  speedToPosition,
} from './speed-math'

export function SpeedPanel() {
  const clip = useLiveSelectedClip()
  if (!clip) return null
  const preset = SPEED_PRESETS.find((speed) => speed === clip.speed)
  return (
    <div className='flex flex-col gap-4'>
      <ToggleGroup
        type='single'
        aria-label={strings.timing.presets}
        value={preset === undefined ? '' : String(preset)}
        onValueChange={(value) => {
          if (value)
            edit((project) => setClipSpeed(project, clip.id, Number(value)))
        }}
        className='w-full'
      >
        {SPEED_PRESETS.map((speed) => (
          <ToggleGroupItem key={speed} value={String(speed)}>
            {formatSpeed(speed)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <LiveSlider
        label={strings.timing.speed}
        value={speedToPosition(clip.speed)}
        min={speedToPosition(MIN_SPEED)}
        max={speedToPosition(MAX_SPEED)}
        step={0.005}
        format={formatSpeedPosition}
        change={(project, position) =>
          setClipSpeed(project, clip.id, positionToSpeed(position))
        }
      />
    </div>
  )
}
