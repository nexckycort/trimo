import type { Project } from '@trimo/core'
import { type PointerEvent, useRef } from 'react'
import { Slider } from '@/components/ui/slider'
import {
  cancelPreview,
  commitPreview,
  edit,
  previewEdit,
  startPreview,
} from '../editor-store'

export function LiveSlider({
  label,
  value,
  min,
  max,
  step,
  format,
  change,
  disabled = false,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  format: (value: number) => string
  change: (project: Project, value: number) => Project
  disabled?: boolean
}) {
  const pointer = useRef<number | null>(null)
  const cancel = (event: PointerEvent) => {
    if (pointer.current !== event.pointerId) return
    pointer.current = null
    cancelPreview()
  }
  return (
    <div className='flex items-center gap-3'>
      <Slider
        aria-label={label}
        aria-valuetext={format(value)}
        value={[value]}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) {
            event.preventDefault()
            return
          }
          pointer.current = event.pointerId
          startPreview()
        }}
        onPointerUp={(event) => {
          if (pointer.current !== event.pointerId) return
          pointer.current = null
          commitPreview()
        }}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onValueChange={([next = value]) => {
          if (pointer.current === null) {
            edit((project) => change(project, next))
            return
          }
          previewEdit((project) => change(project, next))
        }}
      />
      <output className='w-14 shrink-0 text-right text-sm tabular-nums'>
        {format(value)}
      </output>
    </div>
  )
}
