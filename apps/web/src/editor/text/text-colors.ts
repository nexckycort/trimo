import { TEXT_COLORS } from '@trimo/theme'

export { TEXT_COLORS } from '@trimo/theme'

export const contrastStroke = (color: string) =>
  color.toLowerCase() === TEXT_COLORS[1].hex
    ? TEXT_COLORS[0].hex
    : TEXT_COLORS[1].hex
