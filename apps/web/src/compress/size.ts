import { BYTES_PER_MEGABYTE, MIN_TARGET_MEGABYTES } from '@trimo/core'

export const sizeRange = (bytes: number) => {
  const max = Math.max(
    MIN_TARGET_MEGABYTES + 1,
    Math.ceil(bytes / BYTES_PER_MEGABYTE)
  )
  return {
    min: MIN_TARGET_MEGABYTES,
    max,
    initial: Math.max(MIN_TARGET_MEGABYTES, Math.round(max / 4)),
  }
}

export const savedPercent = (before: number, after: number) =>
  Math.max(0, Math.round((1 - after / Math.max(before, 1)) * 100))
