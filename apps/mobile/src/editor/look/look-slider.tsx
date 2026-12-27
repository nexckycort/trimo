import {
  MAX_MASK_POSITION,
  MAX_MASK_SIZE,
  MIN_MASK_POSITION,
  MIN_MASK_SIZE,
  type Project,
} from '@trimo/core'
import { formatPercent } from '@/components/ui/slider-math'
import { ParamSlider } from '../rough-cut/param-slider'
import { useLiveEdit } from '../tools/use-live-edit'
import { formatDegrees, formatOffset } from '../transform-geometry'

const formatSigned = (value: number) => {
  'worklet'
  const percent = Math.round(value * 100)
  return percent > 0 ? `+${percent}` : `${percent}`
}

const RANGES = {
  signed: { min: -1, detent: 0, origin: 0 },
  unit: { min: 0 },
  position: {
    min: MIN_MASK_POSITION,
    max: MAX_MASK_POSITION,
    detent: 0.5,
    origin: 0.5,
  },
  size: { min: MIN_MASK_SIZE, max: MAX_MASK_SIZE, detent: 1, origin: 1 },
  degrees: { min: -180, max: 180, step: 1, detent: 0, origin: 0, nudge: 1 },
}

const POINT = 0.01

const FORMATS = {
  signed: formatSigned,
  unit: formatPercent,
  position: formatOffset,
  size: formatPercent,
  degrees: formatDegrees,
}

export function LookSlider({
  label,
  value,
  range,
  disabled = false,
  change,
}: {
  label: string
  value: number
  range: keyof typeof RANGES
  disabled?: boolean
  change: (project: Project, value: number) => Project
}) {
  const liveEdit = useLiveEdit(change)

  return (
    <ParamSlider
      label={label}
      format={FORMATS[range]}
      value={value}
      nudge={POINT}
      {...RANGES[range]}
      disabled={disabled}
      {...liveEdit}
    />
  )
}
