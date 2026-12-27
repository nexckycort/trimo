import { TEXT_COLORS } from '@trimo/theme'

export { TEXT_COLORS } from '@trimo/theme'

export const contrastStroke = (color: string) =>
  color.toLowerCase() === TEXT_COLORS[1].hex
    ? TEXT_COLORS[0].hex
    : TEXT_COLORS[1].hex

export const uniqueSwatches = <T extends { hex: string }>(
  colors: readonly T[]
) => {
  const seen = new Set<string>()
  return colors.filter((color) => {
    const hex = color.hex.toLowerCase()
    if (seen.has(hex)) return false
    seen.add(hex)
    return true
  })
}
