export type TrimRange = { lengthUs: number; maxInUs: number }

export const MIN_WINDOW = 32

export const windowSize = (range: TrimRange, width: number) => {
  'worklet'
  const exact = (width * range.lengthUs) / (range.lengthUs + range.maxInUs)
  return Math.min(width, Math.max(MIN_WINDOW, exact))
}

export const windowLeft = (inUs: number, range: TrimRange, width: number) => {
  'worklet'
  if (range.maxInUs === 0) return 0
  return (inUs / range.maxInUs) * (width - windowSize(range, width))
}

export const startAt = (left: number, range: TrimRange, width: number) => {
  'worklet'
  const travel = width - windowSize(range, width)
  if (travel <= 0) return 0
  return Math.round(Math.min(Math.max(left / travel, 0), 1) * range.maxInUs)
}

export const formatTrimTime = (timeUs: number) => {
  'worklet'
  const tenths = Math.floor(timeUs / 100_000)
  const minutes = Math.floor(tenths / 600)
  const seconds = ((tenths % 600) / 10).toFixed(1).padStart(4, '0')
  return `${minutes}:${seconds}`
}
