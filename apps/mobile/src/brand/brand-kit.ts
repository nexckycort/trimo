import { Schema } from 'effect'
import { normalizeHex } from '@/components/ui/color-math'

export const MAX_BRAND_COLORS = 24
export const MAX_RECENT_COLORS = 6

export const MEDIA_CATEGORIES = [
  'photos',
  'elements',
  'icons',
  'graphics',
  'logos',
] as const

export const HexColor = Schema.String.check(Schema.isPattern(/^#[0-9a-f]{6}$/))

const Size = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

const BrandColor = Schema.Struct({
  id: Schema.String,
  hex: HexColor,
  name: Schema.String,
})

const MediaCategory = Schema.Literals(MEDIA_CATEGORIES)

const BrandMedia = Schema.Struct({
  id: Schema.String,
  category: MediaCategory,
  file: Schema.String,
  width: Size,
  height: Size,
})

export const BrandKit = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  colors: Schema.Array(BrandColor),
  fonts: Schema.Array(Schema.String),
  media: Schema.Array(BrandMedia),
})

export type BrandColor = typeof BrandColor.Type
export type MediaCategory = typeof MediaCategory.Type
export type BrandMedia = typeof BrandMedia.Type
export type BrandKit = typeof BrandKit.Type

export const emptyBrandKit = (id: string, name: string): BrandKit => ({
  id,
  name: name.trim(),
  colors: [],
  fonts: [],
  media: [],
})

export const resourceCount = (kit: BrandKit) =>
  kit.colors.length + kit.fonts.length + kit.media.length

export const mediaIn = (kit: BrandKit, category: MediaCategory) =>
  kit.media.filter((media) => media.category === category)

export const hasBrandColor = (colors: readonly BrandColor[], hex: string) =>
  colors.some((color) => color.hex === hex.toLowerCase())

export const addBrandColor = (kit: BrandKit, id: string, input: string) => {
  const hex = normalizeHex(input)
  if (!hex || hasBrandColor(kit.colors, hex)) return kit
  if (kit.colors.length >= MAX_BRAND_COLORS) return kit
  return { ...kit, colors: [...kit.colors, { id, hex, name: '' }] }
}

export const renameBrandColor = (kit: BrandKit, id: string, name: string) => ({
  ...kit,
  colors: kit.colors.map((color) =>
    color.id === id ? { ...color, name: name.trim() } : color
  ),
})

export const removeBrandColor = (kit: BrandKit, id: string) => ({
  ...kit,
  colors: kit.colors.filter((color) => color.id !== id),
})

export const moveBrandColor = (kit: BrandKit, id: string, by: -1 | 1) => {
  const colors = moveBy(kit.colors, (color) => color.id === id, by)
  return colors === kit.colors ? kit : { ...kit, colors }
}

export const toggleBrandFont = (kit: BrandKit, font: string) => ({
  ...kit,
  fonts: kit.fonts.includes(font)
    ? kit.fonts.filter((favorite) => favorite !== font)
    : [...kit.fonts, font],
})

export const moveBrandFont = (kit: BrandKit, font: string, by: -1 | 1) => {
  const fonts = moveBy(kit.fonts, (favorite) => favorite === font, by)
  return fonts === kit.fonts ? kit : { ...kit, fonts }
}

export const addBrandMedia = (kit: BrandKit, added: readonly BrandMedia[]) =>
  added.length === 0 ? kit : { ...kit, media: [...kit.media, ...added] }

export const removeBrandMedia = (kit: BrandKit, id: string) => ({
  ...kit,
  media: kit.media.filter((media) => media.id !== id),
})

export const moveBrandMedia = (kit: BrandKit, id: string, by: -1 | 1) => {
  const moving = kit.media.find((media) => media.id === id)
  if (!moving) return kit
  const sameCategory = mediaIn(kit, moving.category)
  const reordered = moveBy(sameCategory, (media) => media.id === id, by)
  if (reordered === sameCategory) return kit
  const queue = [...reordered]
  return {
    ...kit,
    media: kit.media.map((media) =>
      media.category === moving.category ? (queue.shift() ?? media) : media
    ),
  }
}

export const rememberColor = <Holder extends { recent: readonly string[] }>(
  holder: Holder,
  input: string
): Holder => {
  const hex = normalizeHex(input)
  if (!hex || holder.recent[0] === hex) return holder
  return {
    ...holder,
    recent: [hex, ...holder.recent.filter((recent) => recent !== hex)].slice(
      0,
      MAX_RECENT_COLORS
    ),
  }
}

export const brandFontsFirst = <Font extends { id: string }>(
  fonts: readonly Font[],
  favorites: readonly string[]
) => {
  const picked = new Set(favorites)
  return [
    ...favorites.flatMap((id) => fonts.filter((font) => font.id === id)),
    ...fonts.filter((font) => !picked.has(font.id)),
  ]
}

const moveBy = <Item>(
  items: readonly Item[],
  matches: (item: Item) => boolean,
  by: -1 | 1
) => {
  const from = items.findIndex(matches)
  const to = from + by
  if (from < 0 || to < 0 || to >= items.length) return items
  const moved = [...items]
  moved.splice(to, 0, ...moved.splice(from, 1))
  return moved
}
