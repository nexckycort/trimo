import { expect, test } from 'bun:test'
import { DECORATION_FONT, FONT_CATALOG, SYSTEM_FONT } from '@trimo/core'
import { fontFace } from './font-face'

test('a decoration is drawn with its own font, out of the picker', () => {
  expect(fontFace(DECORATION_FONT)).toEqual({ fontFamily: DECORATION_FONT })
  expect(FONT_CATALOG.some((font) => font.id === DECORATION_FONT)).toBe(false)
})

test('the system font and unknown fonts fall back to the system face', () => {
  expect(fontFace(SYSTEM_FONT)).toEqual({ fontWeight: '700' })
  expect(fontFace('imported-1')).toEqual({ fontWeight: '700' })
  expect(fontFace('Anton-Regular')).toEqual({ fontFamily: 'Anton-Regular' })
})
