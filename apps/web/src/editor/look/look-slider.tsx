import {
  MAX_MASK_POSITION,
  MAX_MASK_SIZE,
  MIN_MASK_POSITION,
  MIN_MASK_SIZE,
  type Project,
} from '@trimo/core'
import { formatDegrees, formatPercent, formatSigned } from '../tools/format'
import { LiveSlider } from '../tools/live-slider'

const POINT = { step: 0.01, nudge: 0.01 }

const RANGES = {
  signed: { ...POINT, min: -1, max: 1, format: formatSigned },
  unit: { ...POINT, min: 0, max: 1, format: formatPercent },
  position: {
    ...POINT,
    min: MIN_MASK_POSITION,
    max: MAX_MASK_POSITION,
    format: formatPercent,
  },
  size: {
    ...POINT,
    min: MIN_MASK_SIZE,
    max: MAX_MASK_SIZE,
    format: formatPercent,
  },
  degrees: { min: -180, max: 180, step: 1, nudge: 1, format: formatDegrees },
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
  return (
    <div className='flex flex-col gap-1.5'>
      <span className='text-xs font-medium text-muted-foreground'>{label}</span>
      <LiveSlider
        label={label}
        value={value}
        {...RANGES[range]}
        disabled={disabled}
        change={change}
      />
    </div>
  )
}
