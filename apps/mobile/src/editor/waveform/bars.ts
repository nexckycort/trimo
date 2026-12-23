import {
  pxToUs,
  type SpanDrag,
  spanStartUs,
  usToPx,
} from '../timeline/geometry'
import { MIP_FACTOR, PEAK_US } from './peaks'

export const BAR_STEP_PX = 3

export const sourcePlacement = (
  clip: Parameters<typeof spanStartUs>[0],
  drag: SpanDrag,
  originX: number,
  pxPerSecond: number
) => {
  'worklet'
  const speed = clip.speed ?? 1
  const startUs = drag.mode === 'move' ? spanStartUs(clip, drag) : clip.startUs
  return {
    zeroPx: originX + usToPx(startUs - clip.inUs / speed, pxPerSecond),
    pxPerSecond: pxPerSecond / speed,
  }
}

export const visibleBars = (
  left: number,
  right: number,
  viewWidth: number,
  zeroPx: number
) => {
  'worklet'
  return {
    first: Math.ceil((Math.max(left, 0) - zeroPx) / BAR_STEP_PX),
    end: Math.ceil((Math.min(right, viewWidth) - zeroPx) / BAR_STEP_PX - 0.5),
  }
}

export const barPeaks = (levelCount: number, pxPerSecond: number) => {
  'worklet'
  const barUs = pxToUs(BAR_STEP_PX, pxPerSecond)
  const level = Math.max(
    0,
    Math.min(
      levelCount - 1,
      Math.floor(Math.log(barUs / PEAK_US) / Math.log(MIP_FACTOR))
    )
  )
  return { level, perBar: barUs / (PEAK_US * MIP_FACTOR ** level) }
}

export const barHeight = (peaks: Uint8Array, bar: number, perBar: number) => {
  'worklet'
  const from = Math.floor(bar * perBar)
  const to = Math.min(
    peaks.length,
    Math.max(from + 1, Math.floor((bar + 1) * perBar))
  )
  let top = 0
  for (let index = Math.max(from, 0); index < to; index++)
    if (peaks[index]! > top) top = peaks[index]!
  return top / 255
}
