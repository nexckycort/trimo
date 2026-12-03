import type { PlacedClip, TrimEdge } from '@trimo/core'

export const TRACK_HEIGHT = 56
export const TIMELINE_HEIGHT = 96
export const MIN_PX_PER_SECOND = 8
export const MAX_PX_PER_SECOND = 600
export const DEFAULT_PX_PER_SECOND = 60
export const CLIP_GAP = 2
export const HANDLE_WIDTH = 14
const HANDLE_SLOP = 12

export type TrimGrab = {
  clipId: string
  index: number
  edge: TrimEdge
  baseUs: number
}

export type TrimShift = { index: number; edge: TrimEdge; deltaUs: number }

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

export const hitTrimHandle = (
  x: number,
  left: number,
  right: number
): TrimEdge | null => {
  'worklet'
  const toStart = Math.abs(x - (left - HANDLE_WIDTH / 2))
  const toEnd = Math.abs(x - (right + HANDLE_WIDTH / 2))
  if (Math.min(toStart, toEnd) > HANDLE_WIDTH / 2 + HANDLE_SLOP) return null
  return toStart <= toEnd ? 'start' : 'end'
}

export const appliedTrimDeltaUs = (
  grab: TrimGrab,
  clips: readonly PlacedClip[],
  deltaUs: number
) => {
  'worklet'
  const clip = clips[grab.index]
  if (!clip || clip.id !== grab.clipId) return 0
  return (grab.edge === 'start' ? clip.inUs : clip.outUs) === grab.baseUs
    ? deltaUs
    : 0
}

export const trimShiftUs = (trim: TrimShift, index: number, side: TrimEdge) => {
  'worklet'
  if (index === trim.index) return side === trim.edge ? trim.deltaUs : 0
  return (trim.edge === 'end') === index > trim.index ? trim.deltaUs : 0
}
