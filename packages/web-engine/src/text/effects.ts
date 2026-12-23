import type { EngineText } from '@trimo/core'

export const BLUR_STEPS = 16
export const WAVE_HEIGHT = 0.18
export const WAVE_LENGTH = 6
export const CURSOR_WIDTH = 0.06
export const HALO_RADIUS = 0.25
const DARK_LUMINANCE = 0.25

const animates = (text: EngineText, kind: 'blur' | 'glow') =>
  text.animIn.kind === kind || text.animOut.kind === kind

export const isGlowing = (text: EngineText) =>
  animates(text, 'glow') || text.animLoop.kind === 'glow'

export const effectMargin = (text: EngineText) => {
  if (isGlowing(text) || animates(text, 'blur')) return 0.6
  return text.animLoop.kind === 'wave' ? 0.2 : 0
}

export const blurStep = (blur: number) =>
  Math.round(Math.min(1, Math.max(0, blur * 2)) * BLUR_STEPS)

// A gaussian's sigma is about half the radius the other engines blur by.
export const sigmaOf = (step: number, fontSize: number) =>
  ((step / BLUR_STEPS / 2) * fontSize) / 2

export const colorChannels = (color: string) => {
  const rgb = Number.parseInt(color.slice(1), 16)
  return [(rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255] as [
    number,
    number,
    number,
  ]
}

export const haloColor = (color: string) => {
  const [red, green, blue] = colorChannels(color).map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  )
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue! < DARK_LUMINANCE
    ? '#ffffff'
    : color
}
