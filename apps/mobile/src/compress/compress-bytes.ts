import { locale } from '@/i18n/strings'
import { createFormatBytes } from '../export/format-bytes'

export const formatBytes = createFormatBytes(locale)

export const totalBytes = (sizes: readonly number[]) =>
  sizes.reduce((sum, bytes) => sum + bytes, 0)
