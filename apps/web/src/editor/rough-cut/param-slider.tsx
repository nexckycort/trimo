import { Slider } from '@/components/ui/slider'

export function ParamSlider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  format: (value: number) => string
  onChange: (value: number) => void
}) {
  return (
    <div className='flex flex-col gap-1.5'>
      <div className='flex items-baseline justify-between text-sm'>
        <span>{label}</span>
        <output className='tabular-nums text-muted-foreground'>
          {format(value)}
        </output>
      </div>
      <Slider
        aria-label={label}
        aria-valuetext={format(value)}
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([next = value]) => onChange(next)}
      />
    </div>
  )
}
