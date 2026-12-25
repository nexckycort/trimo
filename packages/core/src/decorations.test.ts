import { describe, expect, test } from 'bun:test'
import {
  DECORATION_FONT,
  DECORATIONS,
  decorationGlyph,
  decorationOf,
  isDecoration,
} from './decorations.ts'
import { FONT_CATALOG } from './font-catalog.ts'

describe('decorations', () => {
  test('every glyph reads back as its decoration', () => {
    expect(
      DECORATIONS.map((decoration) =>
        decorationOf({
          font: DECORATION_FONT,
          text: decorationGlyph(decoration),
        })
      )
    ).toEqual([...DECORATIONS])
  })

  test('words in another font are not a decoration', () => {
    expect(isDecoration({ font: 'Anton-Regular' })).toBe(false)
    expect(
      decorationOf({ font: 'Anton-Regular', text: decorationGlyph('star') })
    ).toBeUndefined()
  })

  test('the decoration font is not offered as a font for words', () => {
    expect(FONT_CATALOG.some((font) => font.id === DECORATION_FONT)).toBe(false)
  })
})
