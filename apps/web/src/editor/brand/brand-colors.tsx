import {
  MAX_BRAND_COLORS,
  type BrandColor,
  moveBrandColor,
  removeBrandColor,
  renameBrandColor,
} from '@trimo/core'
import { media } from '@trimo/theme'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { strings } from '@/i18n/strings'
import { saveBrandColor, updateBrandKit, useBrandColors } from './brand-store'
import { BrandResourceActions } from './resource-actions'

export function BrandColors() {
  const colors = useBrandColors()
  const [hex, setHex] = useState(media.frame)

  return (
    <div className='space-y-3'>
      <form
        className='flex flex-wrap items-center gap-2'
        onSubmit={(event) => {
          event.preventDefault()
          void saveBrandColor(hex)
        }}
      >
        <input
          type='color'
          className='h-9 w-12 rounded border border-input bg-background'
          value={hex}
          aria-label={strings.brand.custom}
          onChange={(event) => setHex(event.currentTarget.value)}
        />
        <Button disabled={colors.length >= MAX_BRAND_COLORS} type='submit'>
          {strings.brand.addColor}
        </Button>
      </form>
      {colors.length >= MAX_BRAND_COLORS ? (
        <p>{strings.brand.full(MAX_BRAND_COLORS)}</p>
      ) : null}
      {colors.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {strings.brand.colorsEmpty}
        </p>
      ) : null}
      <ul className='space-y-2'>
        {colors.map((color, index) => (
          <li key={color.id} className='flex flex-wrap items-center gap-2'>
            <span
              className='size-6 shrink-0 rounded border'
              style={{ backgroundColor: color.hex }}
            />
            <ColorName key={color.name} color={color} />
            <BrandResourceActions
              label={color.name || color.hex}
              previous={
                index > 0
                  ? () =>
                      void updateBrandKit((kit) =>
                        moveBrandColor(kit, color.id, -1)
                      )
                  : undefined
              }
              next={
                index < colors.length - 1
                  ? () =>
                      void updateBrandKit((kit) =>
                        moveBrandColor(kit, color.id, 1)
                      )
                  : undefined
              }
              remove={() =>
                void updateBrandKit((kit) => removeBrandColor(kit, color.id))
              }
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

function ColorName({ color }: { color: BrandColor }) {
  return (
    <Input
      className='min-w-20 flex-1'
      aria-label={strings.brand.renameColor(color.name || color.hex)}
      defaultValue={color.name}
      placeholder={color.hex}
      onBlur={(event) => {
        const name = event.currentTarget.value.trim()
        if (name !== color.name)
          void updateBrandKit((kit) => renameBrandColor(kit, color.id, name))
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
      }}
    />
  )
}
