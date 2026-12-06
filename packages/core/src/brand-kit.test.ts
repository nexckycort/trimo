import { expect, test } from 'bun:test'
import {
  addBrandColor,
  addBrandMedia,
  type BrandMedia,
  brandFontsFirst,
  emptyBrandKit,
  MAX_BRAND_COLORS,
  MAX_RECENT_COLORS,
  mediaIn,
  moveBrandColor,
  moveBrandFont,
  moveBrandMedia,
  rememberColor,
  removeBrandColor,
  removeBrandMedia,
  renameBrandColor,
  resourceCount,
  toggleBrandFont,
} from './brand-kit.ts'

const EMPTY_BRAND_KIT = emptyBrandKit('k0', 'Mine')
const NO_RECENT = { recent: [] as readonly string[] }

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
    NO_RECENT
  )
  expect(used.recent).toEqual(['#111111', '#222222'])
  expect(rememberColor(used, '#111111')).toBe(used)
})

test('the recent colors keep only the latest ones', () => {
  const used = Array.from(
    { length: MAX_RECENT_COLORS + 2 },
    (_, index) => `#00000${index}`
  ).reduce(rememberColor, NO_RECENT)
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

test('a font moves one step within the favorites', () => {
  const fonts = ['a', 'b', 'c'].reduce(toggleBrandFont, EMPTY_BRAND_KIT)
  expect(moveBrandFont(fonts, 'c', -1).fonts).toEqual(['a', 'c', 'b'])
  expect(moveBrandFont(fonts, 'a', -1)).toBe(fonts)
  expect(moveBrandFont(fonts, 'missing', 1)).toBe(fonts)
})

const media = (id: string, category: BrandMedia['category']): BrandMedia => ({
  id,
  category,
  file: `${id}.png`,
  width: 100,
  height: 100,
})

const withMedia = addBrandMedia(EMPTY_BRAND_KIT, [
  media('logo1', 'logos'),
  media('photo1', 'photos'),
  media('logo2', 'logos'),
  media('logo3', 'logos'),
])

test('media are listed by category, in the order they were added', () => {
  expect(mediaIn(withMedia, 'logos').map((item) => item.id)).toEqual([
    'logo1',
    'logo2',
    'logo3',
  ])
  expect(mediaIn(withMedia, 'icons')).toEqual([])
})

test('adding no media leaves the kit untouched', () => {
  expect(addBrandMedia(EMPTY_BRAND_KIT, [])).toBe(EMPTY_BRAND_KIT)
})

test('a medium moves among its own category only', () => {
  const moved = moveBrandMedia(withMedia, 'logo2', -1)
  expect(moved.media.map((item) => item.id)).toEqual([
    'logo2',
    'photo1',
    'logo1',
    'logo3',
  ])
  expect(moveBrandMedia(withMedia, 'logo3', 1)).toBe(withMedia)
  expect(moveBrandMedia(withMedia, 'photo1', 1)).toBe(withMedia)
  expect(moveBrandMedia(withMedia, 'missing', 1)).toBe(withMedia)
})

test('a medium is removed by id', () => {
  const removed = removeBrandMedia(withMedia, 'photo1')
  expect(mediaIn(removed, 'photos')).toEqual([])
  expect(removed.media).toHaveLength(3)
})

test('every color, font and medium counts as a resource', () => {
  expect(resourceCount(toggleBrandFont(kit('#111111'), 'a'))).toBe(2)
  expect(resourceCount(withMedia)).toBe(4)
})
