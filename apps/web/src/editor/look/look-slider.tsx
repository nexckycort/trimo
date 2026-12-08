import type { Project } from '@trimo/core'
import { formatPercent, formatSigned } from '../tools/format'
import { LiveSlider } from '../tools/live-slider'

export function LookSlider({
  label,
  value,
  range,
  disabled = false,
  change,
}: {
  label: string
  value: number
  range: 'signed' | 'unit'
  disabled?: boolean
  change: (project: Project, value: number) => Project
}) {
  return (
    <div className='flex flex-col gap-1.5'>
      <span className='text-xs font-medium text-muted-foreground'>{label}</span>
      <LiveSlider
        label={label}
        value={value}
        min={range === 'signed' ? -1 : 0}
        max={1}
        step={0.01}
        nudge={0.01}
        disabled={disabled}
        format={range === 'signed' ? formatSigned : formatPercent}
        change={change}
      />
    </div>
  )
}
