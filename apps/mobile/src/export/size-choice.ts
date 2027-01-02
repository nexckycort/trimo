import {
  BYTES_PER_MEGABYTE,
  MAX_SIZE_LIMIT_MEGABYTES,
  MIN_SIZE_LIMIT_MEGABYTES,
  SIZE_LIMIT_PRESETS_MEGABYTES,
} from '@trimo/core'

export type SizeChoice = 'none' | 'custom' | `${number}`

export const SIZE_CHOICES: readonly SizeChoice[] = [
  ...SIZE_LIMIT_PRESETS_MEGABYTES.map(
    (megabytes): SizeChoice => `${megabytes}`
  ),
  'custom',
  'none',
]

export const sizeChoice = (
  limitBytes: number | null,
  custom: boolean
): SizeChoice => {
  if (limitBytes === null) return custom ? 'custom' : 'none'
  const megabytes = limitBytes / BYTES_PER_MEGABYTE
  if (!custom && SIZE_LIMIT_PRESETS_MEGABYTES.includes(megabytes))
    return `${megabytes}`
  return 'custom'
}

export const parseMegabytes = (text: string) => {
  const normalized = text.trim().replace(',', '.')
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(normalized)) return null
  const value = Number(normalized)
  return value >= MIN_SIZE_LIMIT_MEGABYTES && value <= MAX_SIZE_LIMIT_MEGABYTES
    ? value
    : null
}

export const DEFAULT_CUSTOM_MEGABYTES = 25
