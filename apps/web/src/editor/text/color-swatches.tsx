import type { Project } from '@trimo/core'
import { useEffect, useRef } from 'react'
import ColorizeIcon from '~icons/material-symbols/colorize-outline'
import { strings } from '@/i18n/strings'
import { cn } from '@/lib/utils'
import {
  commitPreview,
  edit,
  editorStore,
  previewEdit,
  startPreview,
} from '../editor-store'
import { TEXT_COLORS } from './text-colors'

export function ColorSwatches({
  label,
  value,
  change,
  disabled,
}: {
  label: string
  value: string | undefined
  change: (project: Project, color: string) => Project
  disabled?: boolean
}) {
  const custom = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const input = custom.current
    input?.addEventListener('change', commitPreview)
    return () => input?.removeEventListener('change', commitPreview)
  }, [])

  return (
    <div
      role='radiogroup'
      aria-label={label}
      aria-disabled={disabled}
      className='flex items-center gap-2 aria-disabled:opacity-50'
    >
      {TEXT_COLORS.map((color) => (
        <button
          key={color.key}
          type='button'
          role='radio'
          aria-checked={value === color.hex}
          aria-label={strings.text.colors[color.key]}
          disabled={disabled}
          onClick={() => edit((project) => change(project, color.hex))}
          className={cn(
            'size-7 shrink-0 rounded-full border outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
            value === color.hex &&
              'ring-2 ring-primary ring-offset-2 ring-offset-card'
          )}
          style={{ backgroundColor: color.hex }}
        />
      ))}
      <label className='relative flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-dashed text-muted-foreground focus-within:ring-[3px] focus-within:ring-ring/50 hover:text-foreground has-disabled:cursor-default [&_svg]:size-4'>
        <ColorizeIcon aria-hidden />
        <input
          ref={custom}
          type='color'
          aria-label={`${label}: ${strings.webText.customColor}`}
          value={value ?? TEXT_COLORS[0].hex}
          disabled={disabled}
          onChange={(event) => {
            const color = event.target.value
            if (editorStore.state.draft === null) startPreview()
            previewEdit((project) => change(project, color))
          }}
          className='absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default'
        />
      </label>
    </div>
  )
}
