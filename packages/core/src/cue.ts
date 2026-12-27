const CUE_PATTERN = /^\d+(?:[.,]\d{1,6})?$/

export const parseCue = (text: string): number | null | 'invalid' => {
  const trimmed = text.trim()
  if (trimmed === '') return null
  if (!CUE_PATTERN.test(trimmed)) return 'invalid'
  const us = Math.round(Number(trimmed.replace(',', '.')) * 1_000_000)
  return Number.isSafeInteger(us) ? us : 'invalid'
}
