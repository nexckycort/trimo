import { describe, expect, test } from 'bun:test'
import { toEngineTimeline } from './engine.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { FONT_CATALOG, FONT_CATEGORIES, matchesSearch } from './font-catalog.ts'
import { parseFont } from './font-file.ts'
import {
  addProjectFont,
  decodeFontLibrary,
  encodeFontLibrary,
  mergeFonts,
  planFontImport,
  usedFonts,
} from './font-library.ts'
import type { ImportedFont, Project } from './project.ts'
import { addText, styleText, SYSTEM_FONT } from './text.ts'

const fontFile = (id: string) =>
  Bun.file(
    new URL(
      `../../../apps/mobile/modules/trimo-engine/fonts/${id}.ttf`,
      import.meta.url
    )
  )

const poppins = await fontFile('Poppins-Bold').bytes()

const uriOf = (fileName: string) => `fonts/${fileName}`

const picked = (bytes: Uint8Array, hash = 'a'.repeat(64)) => ({
  bytes,
  hash,
  fileName: 'my font.ttf',
})

const brand: ImportedFont = {
  id: 'imported-1',
  name: 'Brand',
  uri: 'fonts/imported-1.ttf',
}

const withText = (): Project =>
  addText(projectWith(videoAsset('video', 5_000_000)), 'text', 0, 'Hello')

describe('FONT_CATALOG', () => {
  test('has at least 30 families in every category, without repeats', () => {
    const families = FONT_CATALOG.filter((font) => font.id !== SYSTEM_FONT)
    expect(families.length).toBeGreaterThanOrEqual(30)
    expect(new Set(families.map((font) => font.id)).size).toBe(families.length)
    FONT_CATEGORIES.forEach((category) =>
      expect(families.some((font) => font.category === category)).toBe(true)
    )
  })

  test('every family has a valid bundled file', async () => {
    const parsed = await Promise.all(
      FONT_CATALOG.filter((font) => font.id !== SYSTEM_FONT).map(
        async (font) => [
          font.id,
          parseFont(await fontFile(font.id).bytes())._tag,
        ]
      )
    )
    expect(parsed.filter(([, tag]) => tag !== 'Ok')).toEqual([])
  })

  test('search ignores case, accents and spaces', () => {
    expect(matchesSearch('Bebas Neue', 'bebasn')).toBe(true)
    expect(matchesSearch('Máquina de escribir', 'maquina')).toBe(true)
    expect(matchesSearch('Poppins', 'lobster')).toBe(false)
  })
})

describe('parseFont', () => {
  test('reads the full name', () => {
    expect(parseFont(poppins)).toEqual({
      _tag: 'Ok',
      format: 'ttf',
      name: 'Poppins Bold',
    })
  })

  test.each([
    ['an empty file', new Uint8Array()],
    ['another format', new TextEncoder().encode('not a font at all, sorry')],
    ['a truncated font', poppins.slice(0, 5000)],
    ['a font with a damaged header', poppins.with(4, 0xff)],
  ])('rejects %s', (_, bytes) => {
    expect(parseFont(bytes)).toEqual({ _tag: 'Invalid' })
  })
})

describe('planFontImport', () => {
  test('stores a new font under an id made from its content', () => {
    expect(planFontImport([], picked(poppins), uriOf)).toEqual({
      _tag: 'New',
      fileName: `imported-${'a'.repeat(32)}.ttf`,
      font: {
        id: `imported-${'a'.repeat(32)}`,
        name: 'Poppins Bold',
        uri: `fonts/imported-${'a'.repeat(32)}.ttf`,
      },
    })
  })

  test('finds a font that was already imported', () => {
    const first = planFontImport([], picked(poppins), uriOf)
    if (first._tag !== 'New') throw new Error('expected a new font')
    expect(planFontImport([first.font], picked(poppins), uriOf)).toEqual({
      _tag: 'Duplicate',
      font: first.font,
    })
  })

  test('rejects a file that is not a font', () => {
    expect(planFontImport([], picked(new Uint8Array(20)), uriOf)).toEqual({
      _tag: 'Invalid',
    })
  })
})

test('the library survives a round trip and a damaged file opens empty', () => {
  expect(decodeFontLibrary(encodeFontLibrary([brand]))).toEqual([brand])
  expect(decodeFontLibrary('{')).toEqual([])
})

describe('project fonts', () => {
  test('only the fonts a text uses reach the engine', () => {
    const project = addProjectFont(withText(), brand)
    expect(toEngineTimeline(project).fonts).toEqual({})
    expect(
      toEngineTimeline(styleText(project, 'text', { font: brand.id })).fonts
    ).toEqual({ [brand.id]: brand.uri })
  })

  test('a font used only by a span counts as used', () => {
    const project = addProjectFont(withText(), brand)
    const spanned = {
      ...project,
      texts: project.texts.map((text) => ({
        ...text,
        spans: [{ start: 0, end: 2, font: brand.id }],
      })),
    }
    expect(usedFonts(spanned)).toEqual([brand])
  })

  test('changing the font keeps size, color, alignment and position', () => {
    const project = withText()
    expect(styleText(project, 'text', { font: brand.id }).texts).toEqual(
      project.texts.map((text) => ({ ...text, font: brand.id }))
    )
  })

  test('adding the same font twice changes nothing', () => {
    const project = addProjectFont(withText(), brand)
    expect(addProjectFont(project, brand)).toBe(project)
    expect(mergeFonts([brand], Object.values(project.fonts ?? {}))).toEqual([
      brand,
    ])
    expect(mergeFonts([], Object.values(project.fonts ?? {}))).toEqual([brand])
  })
})
