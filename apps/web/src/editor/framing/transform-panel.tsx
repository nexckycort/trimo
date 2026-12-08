import {
  type Clip,
  fillClip,
  fitClip,
  flipClip,
  MAX_OVERLAY_SCALE,
  MIN_OVERLAY_SCALE,
  rotateClip,
  setClipTransformAt,
  type Transform,
  transformAtOffset,
} from '@trimo/core'
import type { ReactNode } from 'react'
import FitScreenIcon from '~icons/material-symbols/fit-screen'
import FlipIcon from '~icons/material-symbols/flip'
import FullscreenIcon from '~icons/material-symbols/fullscreen'
import RotateIcon from '~icons/material-symbols/rotate-90-degrees-cw'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { formatPercent } from '../tools/format'
import { LiveSlider } from '../tools/live-slider'
import { selectedClipStartUs } from '../tools/selected'
import { useLiveSelectedClip, useLiveToolState } from '../tools/tool-hooks'
import { useAtPlayhead } from '../tools/use-at-playhead'
import { playheadUs } from '../transport'

export function TransformPanel() {
  const clip = useLiveSelectedClip()
  const startUs = useLiveToolState(selectedClipStartUs)
  if (!clip) return null
  const actions = [
    { label: strings.framing.fit, icon: FitScreenIcon, change: fitClip },
    { label: strings.framing.fill, icon: FullscreenIcon, change: fillClip },
    { label: strings.framing.rotate, icon: RotateIcon, change: rotateClip },
  ]
  return (
    <div className='flex flex-col gap-4'>
      <div className='grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-1'>
        {actions.map((action) => (
          <FramingAction
            key={action.label}
            label={action.label}
            onClick={() => {
              const timeUs = playheadUs()
              edit((project) => action.change(project, clip.id, timeUs))
            }}
          >
            <action.icon />
          </FramingAction>
        ))}
        <FramingAction
          label={strings.framing.flipHorizontal}
          onClick={() => edit((project) => flipClip(project, clip.id, 'x'))}
        >
          <FlipIcon />
        </FramingAction>
        <FramingAction
          label={strings.framing.flipVertical}
          onClick={() => edit((project) => flipClip(project, clip.id, 'y'))}
        >
          <FlipIcon className='rotate-90' />
        </FramingAction>
      </div>
      <PlacementSliders clip={clip} startUs={startUs} />
    </div>
  )
}

function FramingAction({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      variant='ghost'
      className='h-auto flex-col gap-1 px-1 py-2 text-xs font-normal'
      onClick={onClick}
    >
      {children}
      {label}
    </Button>
  )
}

function PlacementSliders({ clip, startUs }: { clip: Clip; startUs: number }) {
  const at = (key: keyof Transform) => (timeUs: number) =>
    transformAtOffset(clip, timeUs - startUs)[key]
  const x = useAtPlayhead(at('x'))
  const y = useAtPlayhead(at('y'))
  const scale = useAtPlayhead(at('scale'))
  const rotation = useAtPlayhead(at('rotation'))
  const rows = [
    {
      label: strings.webVisual.positionX,
      value: x,
      key: 'x',
      min: 0,
      max: 1,
      step: 0.005,
      nudge: 0.01,
      format: formatPercent,
    },
    {
      label: strings.webVisual.positionY,
      value: y,
      key: 'y',
      min: 0,
      max: 1,
      step: 0.005,
      nudge: 0.01,
      format: formatPercent,
    },
    {
      label: strings.webVisual.scale,
      value: scale,
      key: 'scale',
      min: MIN_OVERLAY_SCALE,
      max: MAX_OVERLAY_SCALE,
      step: 0.01,
      nudge: 0.01,
      format: formatPercent,
    },
    {
      label: strings.webVisual.rotation,
      value: rotation,
      key: 'rotation',
      min: -180,
      max: 180,
      step: 1,
      nudge: 1,
      format: formatDegrees,
    },
  ] as const
  return rows.map((row) => (
    <div key={row.key} className='flex flex-col gap-1.5'>
      <span className='text-xs font-medium text-muted-foreground'>
        {row.label}
      </span>
      <LiveSlider
        label={row.label}
        value={row.value}
        min={row.min}
        max={row.max}
        step={row.step}
        nudge={row.nudge}
        format={row.format}
        change={(project, value) =>
          setClipTransformAt(project, clip.id, playheadUs(), {
            [row.key]: value,
          })
        }
      />
    </div>
  ))
}

const formatDegrees = (degrees: number) => `${Math.round(degrees)}°`
