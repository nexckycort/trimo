import { formatTimecode } from '@trimo/core'

const CUE_PATTERN = /^\d+(?:[.,]\d{1,6})?$/

export const parseCue = (text: string): number | null | 'invalid' => {
  const trimmed = text.trim()
  if (trimmed === '') return null
  if (!CUE_PATTERN.test(trimmed)) return 'invalid'
  const us = Math.round(Number(trimmed.replace(',', '.')) * 1_000_000)
  return Number.isSafeInteger(us) ? us : 'invalid'
}

export const cueLabel = (us: number, separator: string) => {
  const tenths = Math.floor((us % 1_000_000) / 100_000)
  return tenths === 0
    ? formatTimecode(us)
    : formatTimecode(us) + separator + tenths
}
