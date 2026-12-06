import { SYSTEM_FONT } from '@trimo/core'
import type { CSSProperties } from 'react'
import { strings } from '@/i18n/strings'

export const TEXT_FONTS = [
  { id: SYSTEM_FONT, label: strings.textStyle.systemFont },
  { id: 'Poppins-Bold', label: 'Poppins' },
  { id: 'Anton-Regular', label: 'Anton' },
  { id: 'BebasNeue-Regular', label: 'Bebas Neue' },
  { id: 'AbrilFatface-Regular', label: 'Abril' },
  { id: 'Pacifico-Regular', label: 'Pacifico' },
  { id: 'Lobster-Regular', label: 'Lobster' },
  { id: 'PermanentMarker-Regular', label: 'Marker' },
  { id: 'SpaceMono-Bold', label: 'Space Mono' },
] as const

const FILES = import.meta.glob<string>(
  '../../../../mobile/modules/trimo-engine/fonts/*.ttf',
  { eager: true, query: '?url', import: 'default' }
)

const bundled = new Set(
  Object.entries(FILES).flatMap(([path, url]) => {
    const id = path.split('/').at(-1)?.replace('.ttf', '')
    if (!id) return []
    document.fonts.add(new FontFace(id, `url(${url})`))
    return [id]
  })
)

export const fontStyle = (id: string): CSSProperties =>
  bundled.has(id)
    ? { fontFamily: `"${id}"` }
    : { fontFamily: 'system-ui, sans-serif', fontWeight: 700 }
