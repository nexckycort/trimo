import { moveBrandFont, SYSTEM_FONT, toggleBrandFont } from '@trimo/core'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { updateBrandKit, useBrandFonts } from './brand-store'
import { BrandResourceActions } from './resource-actions'

const FONT_OPTIONS = [
  { id: SYSTEM_FONT, label: strings.webBrand.systemFont },
  { id: 'Poppins-Bold', label: 'Poppins' },
  { id: 'Anton-Regular', label: 'Anton' },
  { id: 'BebasNeue-Regular', label: 'Bebas Neue' },
  { id: 'AbrilFatface-Regular', label: 'Abril' },
  { id: 'Pacifico-Regular', label: 'Pacifico' },
  { id: 'Lobster-Regular', label: 'Lobster' },
  { id: 'PermanentMarker-Regular', label: 'Marker' },
  { id: 'SpaceMono-Bold', label: 'Space Mono' },
]

export function BrandFonts() {
  const fonts = useBrandFonts()
  const [font, setFont] = useState('')
  const favorites = new Set(fonts)
  const available = FONT_OPTIONS.filter((option) => !favorites.has(option.id))
  return (
    <div className='space-y-3'>
      {fonts.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {strings.brand.fontsEmpty}
        </p>
      ) : null}
      <form
        className='flex flex-wrap gap-2'
        onSubmit={(event) => {
          event.preventDefault()
          const id = font || available[0]?.id
          if (!id) return
          void updateBrandKit((kit) =>
            kit.fonts.includes(id) ? kit : toggleBrandFont(kit, id)
          )
          setFont('')
        }}
      >
        <select
          className='h-9 min-w-24 rounded border border-input bg-background px-2 text-sm'
          value={font || available[0]?.id || ''}
          onChange={(event) => setFont(event.currentTarget.value)}
          aria-label={strings.brand.moreFonts}
          disabled={available.length === 0}
        >
          {available.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        <Button type='submit' disabled={available.length === 0}>
          {strings.editor.add}
        </Button>
      </form>
      <ul>
        {fonts.map((id, index) => {
          const name =
            FONT_OPTIONS.find((option) => option.id === id)?.label ?? id
          return (
            <li
              key={id}
              className='flex flex-wrap items-center justify-between gap-2'
            >
              <span>{name}</span>
              <BrandResourceActions
                label={name}
                previous={
                  index > 0
                    ? () =>
                        void updateBrandKit((kit) => moveBrandFont(kit, id, -1))
                    : undefined
                }
                next={
                  index < fonts.length - 1
                    ? () =>
                        void updateBrandKit((kit) => moveBrandFont(kit, id, 1))
                    : undefined
                }
                remove={() =>
                  void updateBrandKit((kit) => ({
                    ...kit,
                    fonts: kit.fonts.filter((favorite) => favorite !== id),
                  }))
                }
              />
            </li>
          )
        })}
      </ul>
    </div>
  )
}
