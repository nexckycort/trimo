import { expect, test } from 'bun:test'
import {
  addBrandColor,
  brandFontsFirst,
  decodeBrandKit,
  EMPTY_BRAND_KIT,
  encodeBrandKit,
  MAX_BRAND_COLORS,
  MAX_RECENT_COLORS,
  moveBrandColor,
  rememberColor,
  removeBrandColor,
  renameBrandColor,
  toggleBrandFont,
} from './brand-kit'

const kit = (...hexes: string[]) =>
  hexes.reduce(
    (current, hex, index) => addBrandColor(current, `c${index}`, hex),
    EMPTY_BRAND_KIT
  )

test('a color is added once, normalized', () => {
  const added = kit('#FF8800', 'f80')
  expect(added.colors).toEqual([{ id: 'c0', hex: '#ff8800', name: '' }])
})

test('an invalid color leaves the kit untouched', () => {
  expect(addBrandColor(EMPTY_BRAND_KIT, 'c0', 'nope')).toBe(EMPTY_BRAND_KIT)
})

test('the kit stops growing at its limit', () => {
  const full = kit(
    ...Array.from({ length: MAX_BRAND_COLORS }, (_, index) =>
      index.toString(16).padStart(6, '0')
    )
  )
  expect(addBrandColor(full, 'extra', '#abcdef')).toBe(full)
})

test('a color is renamed, trimmed, without touching the others', () => {
  const renamed = renameBrandColor(kit('#111111', '#222222'), 'c1', ' Primary ')
  expect(renamed.colors.map((color) => color.name)).toEqual(['', 'Primary'])
})

test('a color is removed by id', () => {
  const removed = removeBrandColor(kit('#111111', '#222222'), 'c0')
  expect(removed.colors.map((color) => color.id)).toEqual(['c1'])
})

test('a color moves one step and stops at the edges', () => {
  const colors = kit('#111111', '#222222', '#333333')
  const ids = (moved: typeof colors) => moved.colors.map((color) => color.id)
  expect(ids(moveBrandColor(colors, 'c2', -1))).toEqual(['c0', 'c2', 'c1'])
  expect(ids(moveBrandColor(colors, 'c0', 1))).toEqual(['c1', 'c0', 'c2'])
  expect(moveBrandColor(colors, 'c0', -1)).toBe(colors)
  expect(moveBrandColor(colors, 'c2', 1)).toBe(colors)
  expect(moveBrandColor(colors, 'missing', 1)).toBe(colors)
})

test('a used color moves to the front of the recent colors, once', () => {
  const used = ['#111111', '#222222', '#111111'].reduce(
    rememberColor,
    EMPTY_BRAND_KIT
  )
  expect(used.recent).toEqual(['#111111', '#222222'])
  expect(rememberColor(used, '#111111')).toBe(used)
})

test('the recent colors keep only the latest ones', () => {
  const used = Array.from(
    { length: MAX_RECENT_COLORS + 2 },
    (_, index) => `#00000${index}`
  ).reduce(rememberColor, EMPTY_BRAND_KIT)
  expect(used.recent).toHaveLength(MAX_RECENT_COLORS)
  expect(used.recent[0]).toBe(`#00000${MAX_RECENT_COLORS + 1}`)
})

test('a font toggles in and out of the favorites', () => {
  const once = toggleBrandFont(EMPTY_BRAND_KIT, 'Anton-Regular')
  expect(once.fonts).toEqual(['Anton-Regular'])
  expect(toggleBrandFont(once, 'Anton-Regular').fonts).toEqual([])
})

test('favorite fonts come first, in the order they were picked', () => {
  const fonts = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
  expect(
    brandFontsFirst(fonts, ['c', 'missing', 'a']).map((font) => font.id)
  ).toEqual(['c', 'a', 'b', 'd'])
})

test('a saved kit decodes back to the same values', () => {
  const saved = rememberColor(
    toggleBrandFont(kit('#ff8800'), 'Anton-Regular'),
    '#00ff00'
  )
  expect(decodeBrandKit(encodeBrandKit(saved))).toEqual(saved)
})

test('a damaged or invalid file falls back to an empty kit', () => {
  expect(decodeBrandKit('{"colors":')).toBe(EMPTY_BRAND_KIT)
  expect(
    decodeBrandKit(
      JSON.stringify({
        colors: [{ id: 'a', hex: 'red', name: '' }],
        fonts: [],
        recent: [],
      })
    )
  ).toBe(EMPTY_BRAND_KIT)
})
