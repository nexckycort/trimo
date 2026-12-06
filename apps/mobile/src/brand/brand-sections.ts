import { MEDIA_CATEGORIES, type MediaCategory } from '@trimo/core'
import type { SymbolViewProps } from 'expo-symbols'

export const BRAND_SECTIONS = ['colors', 'fonts', ...MEDIA_CATEGORIES] as const

export type BrandSection = (typeof BRAND_SECTIONS)[number]

export const isBrandSection = (value: unknown): value is BrandSection =>
  BRAND_SECTIONS.some((section) => section === value)

export const isMediaCategory = (
  section: BrandSection
): section is MediaCategory =>
  MEDIA_CATEGORIES.some((category) => category === section)

export const SECTION_SYMBOLS: Record<BrandSection, SymbolViewProps['name']> = {
  colors: { ios: 'drop', android: 'water_drop', web: 'water_drop' },
  fonts: { ios: 'textformat', android: 'text_fields', web: 'text_fields' },
  photos: { ios: 'photo', android: 'image', web: 'image' },
  elements: { ios: 'sparkle', android: 'auto_awesome', web: 'auto_awesome' },
  icons: { ios: 'heart', android: 'favorite', web: 'favorite' },
  graphics: { ios: 'chart.bar', android: 'bar_chart', web: 'bar_chart' },
  logos: {
    ios: 'square.3.layers.3d',
    android: 'layers',
    web: 'layers',
  },
}

export const GALLERY_ICON = {
  ios: 'photo.on.rectangle',
  android: 'photo_library',
  web: 'photo_library',
} as const

export const FILES_ICON = {
  ios: 'folder',
  android: 'folder',
  web: 'folder',
} as const

export const BRAND_GRADIENT = 'linear-gradient(135deg, #5B8CFF, #B49CFF)'
export const BRAND_ACCENT = '#B49CFF'
