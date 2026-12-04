export type Rgb = { r: number; g: number; b: number }
export type Hsv = { h: number; s: number; v: number }

const clamp = (value: number, min: number, max: number) => {
  'worklet'
  return Math.min(max, Math.max(min, value))
}

const hexByte = (value: number) => {
  'worklet'
  return Math.round(clamp(value, 0, 255))
    .toString(16)
    .padStart(2, '0')
}

export const normalizeHex = (input: string) => {
  const digits = input.trim().replace(/^#/, '').toLowerCase()
  if (/^[0-9a-f]{6}$/.test(digits)) return `#${digits}`
  if (/^[0-9a-f]{3}$/.test(digits)) return `#${digits.replace(/./g, '$&$&')}`
  return null
}

export const parseChannel = (input: string) => {
  const text = input.trim()
  if (!/^\d{1,3}$/.test(text)) return null
  const value = Number(text)
  return value <= 255 ? value : null
}

export const hexToRgb = (hex: string): Rgb => {
  'worklet'
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
  }
}

export const rgbToHex = (rgb: Rgb) => {
  'worklet'
  return `#${hexByte(rgb.r)}${hexByte(rgb.g)}${hexByte(rgb.b)}`
}

export const rgbToHsv = (rgb: Rgb): Hsv => {
  'worklet'
  const r = rgb.r / 255
  const g = rgb.g / 255
  const b = rgb.b / 255
  const max = Math.max(r, g, b)
  const delta = max - Math.min(r, g, b)
  const s = max === 0 ? 0 : delta / max
  if (delta === 0) return { h: 0, s, v: max }
  const sector =
    max === r
      ? ((g - b) / delta) % 6
      : max === g
        ? (b - r) / delta + 2
        : (r - g) / delta + 4
  return { h: (sector * 60 + 360) % 360, s, v: max }
}

export const hsvToRgb = (hsv: Hsv): Rgb => {
  'worklet'
  const h = (((hsv.h % 360) + 360) % 360) / 60
  const s = clamp(hsv.s, 0, 1)
  const v = clamp(hsv.v, 0, 1)
  const chroma = v * s
  const x = chroma * (1 - Math.abs((h % 2) - 1))
  const m = v - chroma
  const [r, g, b] =
    h < 1
      ? [chroma, x, 0]
      : h < 2
        ? [x, chroma, 0]
        : h < 3
          ? [0, chroma, x]
          : h < 4
            ? [0, x, chroma]
            : h < 5
              ? [x, 0, chroma]
              : [chroma, 0, x]
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  }
}

export const hsvToHex = (hsv: Hsv) => {
  'worklet'
  return rgbToHex(hsvToRgb(hsv))
}

export const unitAt = (position: number, length: number) => {
  'worklet'
  return length > 0 ? clamp(position / length, 0, 1) : 0
}
