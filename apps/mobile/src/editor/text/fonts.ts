import { SYSTEM_FONT } from '@trimo/core'
import { StyleSheet } from 'react-native'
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

const systemFont = StyleSheet.create({ face: { fontWeight: '700' } }).face

const bundledFonts = StyleSheet.create(
  Object.fromEntries(
    TEXT_FONTS.filter((font) => font.id !== SYSTEM_FONT).map((font) => [
      font.id,
      { fontFamily: font.id },
    ])
  )
)

export const fontFace = (id: string) => bundledFonts[id] ?? systemFont
