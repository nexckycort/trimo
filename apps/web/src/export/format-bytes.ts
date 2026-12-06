import { language } from '@/i18n/strings'

const sizeFormat = { style: 'unit', maximumFractionDigits: 1 } as const
const kilobytes = new Intl.NumberFormat(language, {
  ...sizeFormat,
  unit: 'kilobyte',
})
const megabytes = new Intl.NumberFormat(language, {
  ...sizeFormat,
  unit: 'megabyte',
})
const gigabytes = new Intl.NumberFormat(language, {
  ...sizeFormat,
  unit: 'gigabyte',
})

export const formatBytes = (bytes: number) => {
  if (bytes >= 1_000_000_000) return gigabytes.format(bytes / 1_000_000_000)
  if (bytes >= 1_000_000) return megabytes.format(bytes / 1_000_000)
  return kilobytes.format(bytes / 1_000)
}
