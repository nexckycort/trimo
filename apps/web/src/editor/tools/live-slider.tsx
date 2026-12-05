import { useState } from 'react'
import { Slider } from '@/components/ui/slider'

export function LiveSlider({
  label,
  value,
  min,
  max,
  step,
  format,
  onPreview,
  onCommit,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  format: (value: number) => string
  onPreview: (value: number) => void
  onCommit: (value: number) => void
}) {
  const [live, setLive] = useState<number | null>(null)
  const shown = live ?? value
  return (
    <div className='flex items-center gap-3'>
      <Slider
        aria-label={label}
        aria-valuetext={format(shown)}
        value={[shown]}
        min={min}
        max={max}
        step={step}
        onValueChange={([next = shown]) => {
          setLive(next)
          onPreview(next)
        }}
        onValueCommit={([next = shown]) => {
          setLive(null)
          onCommit(next)
        }}
      />
      <output className='w-14 shrink-0 text-right text-sm tabular-nums'>
        {format(shown)}
      </output>
    </div>
  )
}
