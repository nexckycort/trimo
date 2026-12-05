import type { EngineSegment } from '@trimo/core'

type Cut = Pick<
  EngineSegment,
  'kind' | 'uri' | 'startUs' | 'inUs' | 'outUs' | 'speed'
>
export type PlannedCut = Cut & { endUs: number }

export const planCuts = (segments: readonly Cut[]) =>
  segments.map((cut): PlannedCut => ({
    ...cut,
    endUs: cut.startUs + Math.round((cut.outUs - cut.inUs) / cut.speed),
  }))

export const cutIndexAt = (cuts: readonly PlannedCut[], timeUs: number) => {
  let start = 0
  let end = cuts.length
  while (start < end) {
    const middle = (start + end) >>> 1
    if (cuts[middle]!.startUs <= timeUs) start = middle + 1
    else end = middle
  }
  return timeUs < (cuts[start - 1]?.endUs ?? 0) ? start - 1 : -1
}

export const sourceTimeAt = (cut: PlannedCut, timeUs: number) =>
  Math.min(
    cut.outUs - 1,
    cut.inUs + Math.max(0, Math.round((timeUs - cut.startUs) * cut.speed))
  )

type FrameTiming = { timestamp: number; duration: number | null }

export const frameIndexAt = (
  frames: readonly FrameTiming[],
  timeUs: number
) => {
  let index = 0
  while (index + 1 < frames.length && frames[index + 1]!.timestamp <= timeUs)
    index++
  return frames.length > 0 && frames[index]!.timestamp <= timeUs ? index : -1
}

export const frameCovers = (
  frame: FrameTiming,
  next: FrameTiming | undefined,
  timeUs: number
) =>
  next
    ? timeUs < next.timestamp
    : timeUs < frame.timestamp + (frame.duration ?? 0)
