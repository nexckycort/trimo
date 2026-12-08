import { useState } from 'react'
import { cn } from '@/lib/utils'
import { Slider } from './slider'

export function SteppedSlider({
  labels,
  index,
  disabled = false,
  className,
  'aria-label': label,
  onIndexCommit,
}: {
  labels: readonly string[]
  index: number
  disabled?: boolean
  className?: string
  'aria-label': string
  onIndexCommit: (index: number) => void
}) {
  const [dragged, setDragged] = useState<number | null>(null)
  const shown = dragged ?? index
  const last = Math.max(labels.length - 1, 1)
  const commit = (step: number) => {
    setDragged(null)
    onIndexCommit(step)
  }
  return (
    <div
      data-slot='stepped-slider'
      className={cn('flex flex-col gap-2', className)}
    >
      <Slider
        aria-label={label}
        aria-valuetext={labels[shown]}
        value={[shown]}
        min={0}
        max={last}
        step={1}
        disabled={disabled}
        onValueChange={([next = shown]) => setDragged(next)}
        onValueCommit={([next = shown]) => commit(next)}
      />
      <div className='relative h-8 text-xs font-medium'>
        {labels.map((text, step) => (
          <button
            key={text}
            type='button'
            tabIndex={-1}
            disabled={disabled}
            onClick={() => commit(step)}
            style={{ left: `${(step / last) * 100}%` }}
            className={cn(
              'absolute top-0 max-w-24 leading-tight text-muted-foreground hover:text-foreground disabled:pointer-events-none',
              step === 0
                ? 'text-left'
                : step === labels.length - 1
                  ? '-translate-x-full text-right'
                  : '-translate-x-1/2 text-center',
              step === shown && 'text-foreground'
            )}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}
