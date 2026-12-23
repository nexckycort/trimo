import {
  FONT_CATALOG,
  type FontCategory,
  isImportedFont,
  SYSTEM_FONT,
} from '@trimo/core'
import type { CSSProperties } from 'react'
import { strings } from '@/i18n/strings'

export type TextFont = {
  id: string
  label: string
  category: FontCategory | 'mine'
}

export const TEXT_FONTS: readonly TextFont[] = FONT_CATALOG.map((font) =>
  font.id === SYSTEM_FONT
    ? { ...font, label: strings.textStyle.systemFont }
    : font
)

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

export const fontStyle = (id: string): CSSProperties => {
  if (bundled.has(id)) return { fontFamily: `"${id}"` }
  if (isImportedFont(id)) return { fontFamily: `"${id}", system-ui` }
  return { fontFamily: 'system-ui, sans-serif', fontWeight: 700 }
}
