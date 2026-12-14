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
const KEYFRAME_LEAD_US = 250_000

export const firstFrameIndexFrom = (
  frames: readonly FrameTiming[],
  inUs: number
) =>
  frames.findIndex(
    (frame, index) =>
      frame.timestamp >= inUs ||
      inUs <
        (frame.duration === null
          ? (frames[index + 1]?.timestamp ?? frame.timestamp)
          : frame.timestamp + frame.duration)
  )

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

export const SEEK_AHEAD_US = 500_000

export type DecodePlan = { index: number; sourceUs: number; next: number }

export const createPlan = (): DecodePlan => ({
  index: -1,
  sourceUs: 0,
  next: -1,
})

export const planAt = (
  plan: DecodePlan,
  cuts: readonly PlannedCut[],
  timeUs: number,
  lookaheadUs: number
) => {
  plan.index = cutIndexAt(cuts, timeUs)
  const cut = cuts[plan.index]
  const next = cuts[plan.index + 1]
  plan.sourceUs = cut ? sourceTimeAt(cut, timeUs) : 0
  plan.next =
    cut && next && next.startUs - timeUs <= lookaheadUs ? plan.index + 1 : -1
  return plan
}

type Buffered = { startUs: number; endUs: number; seekTargetUs?: number }

export const needsSeek = (buffered: Buffered, targetUs: number) =>
  targetUs < buffered.startUs ||
  targetUs >
    Math.max(buffered.endUs, buffered.seekTargetUs ?? 0) + SEEK_AHEAD_US

export const keyframeSkipsDecode = (
  keyframeUs: number,
  submittedThroughUs: number,
  targetUs: number
) =>
  keyframeUs - submittedThroughUs >= KEYFRAME_LEAD_US && keyframeUs <= targetUs

export const pickStream = (
  streams: readonly (Buffered & { source: unknown; usedAt: number })[],
  source: unknown,
  targetUs: number,
  tick: number
) => {
  let fallback = -1
  let forward = -1
  for (let index = 0; index < streams.length; index++) {
    const stream = streams[index]!
    if (stream.usedAt === tick || stream.source !== source) continue
    if (targetUs >= stream.startUs && targetUs <= stream.endUs) return index
    if (forward < 0 && !needsSeek(stream, targetUs)) forward = index
    if (fallback < 0) fallback = index
  }
  return forward < 0 ? fallback : forward
}
