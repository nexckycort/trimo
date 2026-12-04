import { Option, Schema } from 'effect'
import { normalizeHex } from '@/components/ui/color-math'

export const MAX_BRAND_COLORS = 24
export const MAX_RECENT_COLORS = 6

const HexColor = Schema.String.check(Schema.isPattern(/^#[0-9a-f]{6}$/))

const BrandColor = Schema.Struct({
  id: Schema.String,
  hex: HexColor,
  name: Schema.String,
})

const BrandKit = Schema.Struct({
  colors: Schema.Array(BrandColor),
  fonts: Schema.Array(Schema.String),
  recent: Schema.Array(HexColor),
})

export type BrandColor = typeof BrandColor.Type
export type BrandKit = typeof BrandKit.Type

export const EMPTY_BRAND_KIT: BrandKit = { colors: [], fonts: [], recent: [] }

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(BrandKit))

export const decodeBrandKit = (json: string) =>
  Option.getOrElse(decode(json), () => EMPTY_BRAND_KIT)

export const encodeBrandKit = (kit: BrandKit) => JSON.stringify(kit)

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
  const from = kit.colors.findIndex((color) => color.id === id)
  const to = from + by
  if (from < 0 || to < 0 || to >= kit.colors.length) return kit
  const colors = [...kit.colors]
  colors.splice(to, 0, ...colors.splice(from, 1))
  return { ...kit, colors }
}

export const rememberColor = (kit: BrandKit, input: string) => {
  const hex = normalizeHex(input)
  if (!hex || kit.recent[0] === hex) return kit
  return {
    ...kit,
    recent: [hex, ...kit.recent.filter((recent) => recent !== hex)].slice(
      0,
      MAX_RECENT_COLORS
    ),
  }
}

export const toggleBrandFont = (kit: BrandKit, font: string) => ({
  ...kit,
  fonts: kit.fonts.includes(font)
    ? kit.fonts.filter((favorite) => favorite !== font)
    : [...kit.fonts, font],
})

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
