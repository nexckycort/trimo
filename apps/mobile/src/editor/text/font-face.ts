import { DECORATION_FONT, FONT_CATALOG, SYSTEM_FONT } from '@trimo/core'
import type { TextStyle } from 'react-native'

const SYSTEM_FACE: TextStyle = { fontWeight: '700' }

const BUNDLED_FACES = new Map<string, TextStyle>(
  [...FONT_CATALOG.map((font) => font.id), DECORATION_FONT]
    .filter((id) => id !== SYSTEM_FONT)
    .map((id) => [id, { fontFamily: id }])
)

export const fontFace = (id: string) => BUNDLED_FACES.get(id) ?? SYSTEM_FACE
