import { describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DECORATION_FONT, FONT_CATALOG, SYSTEM_FONT } from '@trimo/core'
import { catalogFontFiles, timelineFontIds } from './fonts.ts'
import { fontUrisOf, isStoredFont } from './stored.ts'

test('every bundled font has a file to load', () => {
  const missing = [
    ...FONT_CATALOG.map((font) => font.id),
    DECORATION_FONT,
  ].filter(
    (id) =>
      id !== SYSTEM_FONT &&
      !existsSync(fileURLToPath(catalogFontFiles(id)[0]!.url))
  )
  expect(missing).toEqual([])
})

describe('timelineFontIds', () => {
  test('lists the system font and each font a text or a span uses', () => {
    const value = {
      font: 'Poppins-Bold',
      spans: [{ start: 0, end: 1, font: 'imported-a' }],
    }
    expect([...timelineFontIds({ texts: [value], fonts: {} })]).toEqual([
      SYSTEM_FONT,
      'Poppins-Bold',
      'imported-a',
    ])
  })
})

test('only files under fonts/ are read from storage', () => {
  expect(isStoredFont('fonts/imported-a.ttf')).toBe(true)
  expect(isStoredFont('fonts/a/b.ttf')).toBe(false)
  expect(isStoredFont('https://example.com/fonts/a.ttf')).toBe(false)
  expect([...fontUrisOf({ fonts: { a: 'fonts/a.ttf' } })]).toEqual([
    'fonts/a.ttf',
  ])
})
