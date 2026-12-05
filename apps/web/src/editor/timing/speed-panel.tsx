import { type Project, setClipSpeed, SPEED_PRESETS } from '@trimo/core'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { edit, previewEdit } from '../editor-store'
import { LiveSlider } from '../tools/live-slider'
import { useSelectedClip } from '../tools/tool-hooks'
import {
  formatSpeed,
  positionToSpeed,
  SLIDER_MAX_SPEED,
  SLIDER_MIN_SPEED,
  speedToPosition,
} from './speed-math'

export function SpeedPanel() {
  const clip = useSelectedClip()
  if (!clip) return null
  const change = (position: number) => (project: Project) =>
    setClipSpeed(project, clip.id, positionToSpeed(position))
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
        min={speedToPosition(SLIDER_MIN_SPEED)}
        max={speedToPosition(SLIDER_MAX_SPEED)}
        step={0.005}
        format={(position) => formatSpeed(positionToSpeed(position))}
        onPreview={(position) => previewEdit(change(position))}
        onCommit={(position) => edit(change(position))}
      />
    </div>
  )
}
