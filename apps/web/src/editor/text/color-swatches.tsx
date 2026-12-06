import { hasBrandColor, MAX_BRAND_COLORS, type Project } from '@trimo/core'
import { useEffect, useEffectEvent, useRef } from 'react'
import BookmarkAddIcon from '~icons/material-symbols/bookmark-add-outline'
import ColorizeIcon from '~icons/material-symbols/colorize-outline'
import { strings } from '@/i18n/strings'
import { cn } from '@/lib/utils'
import {
  rememberCustomColor,
  saveBrandColor,
  useBrandColors,
  useBrandLibrary,
} from '../brand/brand-store'
import { edit, editorStore, previewEdit, startPreview } from '../editor-store'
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
  const brand = useBrandColors()
  const recent = useBrandLibrary(recentOf)
  const commitColor = useEffectEvent((color: string) => {
    edit((project) => change(project, color))
    void rememberCustomColor(color)
  })
  const current = value?.toLowerCase()
  const swatches = [
    ...TEXT_COLORS.map((color) => ({
      key: color.key,
      hex: color.hex,
      label: strings.text.colors[color.key],
    })),
    ...brand.map((color) => ({
      key: color.id,
      hex: color.hex,
      label: strings.brand.brandColor(color.name || color.hex.toUpperCase()),
    })),
    ...recent
      .filter((hex) => !hasBrandColor(brand, hex))
      .map((hex) => ({
        key: hex,
        hex,
        label: strings.brand.recentColor(hex.toUpperCase()),
      })),
  ]
  const unsaved =
    current !== undefined &&
    brand.length < MAX_BRAND_COLORS &&
    !hasBrandColor(brand, current) &&
    !TEXT_COLORS.some((color) => color.hex.toLowerCase() === current)
      ? current
      : null

  useEffect(() => {
    const input = custom.current
    const commit = () => {
      if (input) commitColor(input.value)
    }
    input?.addEventListener('change', commit)
    return () => input?.removeEventListener('change', commit)
  }, [])

  return (
    <div
      role='radiogroup'
      aria-label={label}
      aria-disabled={disabled}
      className='flex flex-wrap items-center gap-2 aria-disabled:opacity-50'
    >
      {swatches.map((color) => (
        <button
          key={color.key}
          type='button'
          role='radio'
          aria-checked={current === color.hex.toLowerCase()}
          aria-label={color.label}
          disabled={disabled}
          onClick={() => edit((project) => change(project, color.hex))}
          className={cn(
            'size-7 shrink-0 rounded-full border outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
            current === color.hex.toLowerCase() &&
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
          onInput={(event) => {
            const color = event.currentTarget.value
            if (editorStore.state.draft === null) startPreview()
            previewEdit((project) => change(project, color))
          }}
          className='absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default'
        />
      </label>
      {unsaved ? (
        <button
          type='button'
          aria-label={strings.brand.addCurrent}
          title={strings.brand.addCurrent}
          disabled={disabled}
          onClick={() => void saveBrandColor(unsaved)}
          className='flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:size-4'
        >
          <BookmarkAddIcon aria-hidden />
        </button>
      ) : null}
    </div>
  )
}

const recentOf = (library: { recent: readonly string[] }) => library.recent
