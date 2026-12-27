import { formatTimecode } from '@trimo/core'

export const cueLabel = (us: number, separator: string) => {
  const tenths = Math.floor((us % 1_000_000) / 100_000)
  return tenths === 0
    ? formatTimecode(us)
    : formatTimecode(us) + separator + tenths
}
