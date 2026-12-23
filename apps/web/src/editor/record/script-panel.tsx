import type { ReactNode } from 'react'
import { Slider } from '@/components/ui/slider'
import { Textarea } from '@/components/ui/textarea'
import { strings } from '@/i18n/strings'
import { updatePrompter, useRecorderSettings } from './recorder-settings'

const copy = strings.recorder

export function ScriptPanel({ children }: { children?: ReactNode }) {
  const prompter = useRecorderSettings().prompter
  return (
    <section
      aria-label={copy.teleprompter}
      className='grid gap-3 rounded-md border p-3'
    >
      <label className='grid gap-1.5 text-sm font-medium'>
        {copy.script}
        <Textarea
          className='min-h-16'
          rows={3}
          value={prompter.script}
          placeholder={copy.scriptPlaceholder}
          onChange={(event) => updatePrompter({ script: event.target.value })}
        />
      </label>
      <PrompterSlider
        label={copy.speed}
        value={prompter.speed}
        min={0.5}
        max={3}
        step={0.1}
        format={(value) => `${value.toFixed(1)}×`}
        onChange={(speed) => updatePrompter({ speed })}
      />
      <PrompterSlider
        label={copy.fontSize}
        value={prompter.fontSize}
        min={18}
        max={48}
        step={1}
        format={(value) => String(Math.round(value))}
        onChange={(fontSize) => updatePrompter({ fontSize })}
      />
      {children}
    </section>
  )
}

export function MirrorSwitch() {
  const prompter = useRecorderSettings().prompter
  return (
    <label className='flex items-center justify-between gap-3 text-sm font-medium'>
      {copy.mirror}
      <input
        type='checkbox'
        role='switch'
        checked={prompter.mirror}
        onChange={(event) => updatePrompter({ mirror: event.target.checked })}
        className='size-4 accent-tint'
      />
    </label>
  )
}

function PrompterSlider({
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
    <div className='grid grid-cols-[6rem_1fr_3rem] items-center gap-3 text-sm'>
      <span className='font-medium'>{label}</span>
      <Slider
        aria-label={label}
        aria-valuetext={format(value)}
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([next = value]) =>
          onChange(Number((Math.round(next / step) * step).toFixed(1)))
        }
      />
      <span className='text-right text-muted-foreground tabular-nums'>
        {format(value)}
      </span>
    </div>
  )
}
