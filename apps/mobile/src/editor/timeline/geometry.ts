export const TRACK_HEIGHT = 56
export const TIMELINE_HEIGHT = 96
export const MIN_PX_PER_SECOND = 8
export const MAX_PX_PER_SECOND = 600
export const DEFAULT_PX_PER_SECOND = 60

export const usToPx = (us: number, pxPerSecond: number) => {
  'worklet'
  return (us / 1_000_000) * pxPerSecond
}

export const pxToUs = (px: number, pxPerSecond: number) => {
  'worklet'
  return (px / pxPerSecond) * 1_000_000
}

export const clamp = (value: number, min: number, max: number) => {
  'worklet'
  return Math.min(Math.max(value, min), max)
}

export const formatTimecodeWorklet = (us: number) => {
  'worklet'
  const total = Math.floor(Math.max(0, us) / 1_000_000)
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes < 10 ? '0' : ''}${minutes}:${seconds < 10 ? '0' : ''}${seconds}`
}
