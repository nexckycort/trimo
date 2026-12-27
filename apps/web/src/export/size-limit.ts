import { MAX_SIZE_LIMIT_MEGABYTES, MIN_SIZE_LIMIT_MEGABYTES } from '@trimo/core'

export const parseSizeLimit = (text: string) => {
  const value = Number(text)
  return value >= MIN_SIZE_LIMIT_MEGABYTES && value <= MAX_SIZE_LIMIT_MEGABYTES
    ? value
    : null
}
