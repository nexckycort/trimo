import { type CubeLut, STORED_LUT_SIZE } from './cube-lut.ts'

export const HSL_BANDS = [
  { id: 'red', angle: 0 },
  { id: 'orange', angle: 30 },
  { id: 'yellow', angle: 60 },
  { id: 'green', angle: 120 },
  { id: 'cyan', angle: 180 },
  { id: 'blue', angle: 240 },
  { id: 'purple', angle: 270 },
  { id: 'magenta', angle: 300 },
] as const

export const HSL_CHANNELS = ['hue', 'saturation', 'lightness'] as const
export type HslBand = (typeof HSL_BANDS)[number]['id']
export type HslMix = Record<(typeof HSL_CHANNELS)[number], number>
export type HslRecipe = Record<HslBand, HslMix>
export const NEUTRAL_HSL_MIX: HslMix = { hue: 0, saturation: 0, lightness: 0 }
export const emptyHslRecipe = (): HslRecipe => ({
  red: NEUTRAL_HSL_MIX,
  orange: NEUTRAL_HSL_MIX,
  yellow: NEUTRAL_HSL_MIX,
  green: NEUTRAL_HSL_MIX,
  cyan: NEUTRAL_HSL_MIX,
  blue: NEUTRAL_HSL_MIX,
  purple: NEUTRAL_HSL_MIX,
  magenta: NEUTRAL_HSL_MIX,
})
export const HSL_LIMITS = { hue: 60, saturation: 100, lightness: 100 }
export const hslBandChanged = (mix: HslMix) =>
  HSL_CHANNELS.some((key) => mix[key] !== 0)
export const HSL_PRESETS = {
  coast: {
    ...emptyHslRecipe(),
    blue: { hue: -27, saturation: 24, lightness: -15 },
    cyan: { hue: -8, saturation: 32, lightness: 8 },
    orange: { hue: -6, saturation: 16, lightness: 10 },
  },
  sunset: {
    ...emptyHslRecipe(),
    red: { hue: 12, saturation: 5, lightness: 10 },
    yellow: { hue: -22, saturation: 12, lightness: 0 },
    green: { hue: -18, saturation: -45, lightness: -15 },
    blue: { hue: 12, saturation: -20, lightness: 2 },
  },
  monoRed: {
    ...emptyHslRecipe(),
    ...Object.fromEntries(
      HSL_BANDS.slice(1).map(({ id }) => [
        id,
        { ...NEUTRAL_HSL_MIX, saturation: -100 },
      ])
    ),
  },
} satisfies Record<string, HslRecipe>

const HEADER = '# TRIMO-HSL-1 '
export const hslRecipeHeader = (recipe: HslRecipe) =>
  HEADER +
  HSL_BANDS.flatMap(({ id }) => HSL_CHANNELS.map((c) => recipe[id][c])).join(
    ' '
  )

export const readHslRecipe = (text: string): HslRecipe | null => {
  const header = text.split('\n', 1)[0]?.trim()
  if (!header?.startsWith(HEADER)) return null
  const parts = header.slice(HEADER.length).split(' ')
  if (parts.length !== HSL_BANDS.length * HSL_CHANNELS.length) return null
  const result = emptyHslRecipe()
  for (const { id } of HSL_BANDS) {
    const mix = { ...NEUTRAL_HSL_MIX }
    for (const channel of HSL_CHANNELS) {
      const raw = parts.shift()
      if (
        !raw ||
        !/^-?\d{1,3}$/.test(raw) ||
        Math.abs(Number(raw)) > HSL_LIMITS[channel]
      )
        return null
      mix[channel] = Number(raw)
    }
    result[id] = mix
  }
  return result
}

const smooth = (v: number) => v * v * (3 - 2 * v)
const unit = (v: number) => Math.max(0, Math.min(1, v))
const channel = (k: number, l: number, a: number) =>
  unit(l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))

export const hslToRgb = (angle: number, s: number, l: number) => {
  const h = ((angle + 360) % 360) / 30
  const a = s * Math.min(l, 1 - l)
  return [
    channel(h, l, a),
    channel((h + 8) % 12, l, a),
    channel((h + 4) % 12, l, a),
  ]
}

export const gradeHsl = (
  recipe: HslRecipe,
  r: number,
  g: number,
  b: number
) => {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const range = max - min
  if (!range) return [r, g, b]
  const sector =
    max === r
      ? (g - b) / range
      : max === g
        ? (b - r) / range + 2
        : (r - g) / range + 4
  const hue = (sector * 60 + 360) % 360
  const index = HSL_BANDS.findIndex((band) => band.angle > hue)
  const left = HSL_BANDS[index < 0 ? HSL_BANDS.length - 1 : index - 1]!
  const right = HSL_BANDS[index < 0 ? 0 : index]!
  const t = smooth((hue - left.angle) / ((right.angle || 360) - left.angle))
  const weight = smooth(unit(range / 0.14))
  const delta = (key: keyof HslMix) =>
    weight * (recipe[left.id][key] * (1 - t) + recipe[right.id][key] * t)
  const light = (max + min) / 2
  const sat = range / (1 - Math.abs(2 * light - 1))
  const amount = delta('saturation') / 100
  return hslToRgb(
    hue + delta('hue'),
    unit(sat + amount * (amount > 0 ? 1 - sat : sat)),
    light + (delta('lightness') / 100) * Math.min(light, 1 - light)
  )
}

export const hslCube = (recipe: HslRecipe): CubeLut => {
  const size = STORED_LUT_SIZE
  const values = new Float32Array(size ** 3 * 3)
  for (let i = 0; i < size ** 3; i++) {
    const r = (i % size) / (size - 1)
    const g = (Math.floor(i / size) % size) / (size - 1)
    const b = Math.floor(i / (size * size)) / (size - 1)
    values.set(gradeHsl(recipe, r, g, b), i * 3)
  }
  return { size, values, title: null }
}
