import {
  DECORATION_FONT,
  decorationAspect,
  decorationGlyph,
  DECORATIONS,
} from '../decorations.ts'
import { DECORATION_GLYPHS } from './shapes.ts'
import { buildFont } from './ttf.ts'

export const DECORATION_FONT_FILE = new URL(
  `../../../../apps/mobile/modules/trimo-engine/fonts/${DECORATION_FONT}.ttf`,
  import.meta.url
)

export const decorationFont = () =>
  buildFont(
    DECORATIONS.map((decoration) => ({
      code: decorationGlyph(decoration).charCodeAt(0),
      advance: decorationAspect(decoration),
      glyph: DECORATION_GLYPHS[decoration],
    })),
    {
      family: 'Trimo Decorations',
      postScript: DECORATION_FONT,
      notice: 'Drawn for Trimo. MIT License.',
    }
  )

if (import.meta.main) await Bun.write(DECORATION_FONT_FILE, decorationFont())
