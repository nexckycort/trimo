import type { AudioClip, LaneLayout, PlacedClip, TrimEdge } from '@trimo/core'

type Span = Pick<
  AudioClip,
  'id' | 'startUs' | 'inUs' | 'outUs' | 'speed' | 'track'
>

export const TRACK_TOP = 30
export const TRACK_HEIGHT = 56
export const LANE_GAP = 6
export const OVERLAY_TOP = TRACK_TOP + TRACK_HEIGHT + LANE_GAP
export const OVERLAY_HEIGHT = 28
export const AUDIO_HEIGHT = 28
export const FILTER_HEIGHT = 24
export const TEXT_HEIGHT = 24
export const MIN_PX_PER_SECOND = 0.05
export const MAX_PX_PER_SECOND = 1800
export const DEFAULT_PX_PER_SECOND = 60
export const CLIP_GAP = 4
export const HANDLE_WIDTH = 14
const HANDLE_SLOP = 17

export type TrimGrab = {
  clipId: string
  index: number
  edge: TrimEdge
  baseUs: number
}

export type TrimShift = { index: number; edge: TrimEdge; deltaUs: number }

export type LaneDragMode = 'move' | TrimEdge

export type Lane = 'track' | 'overlay' | 'audio' | 'filter' | 'text'

export type TimelineLayout = LaneLayout

export type SpanDrag = {
  id: string
  mode: LaneDragMode | null
  deltaUs: number
  baseStartUs: number
  baseInUs: number
  baseOutUs: number
  baseTrack: number
  track: number
}

export const IDLE_SPAN_DRAG: SpanDrag = {
  id: '',
  mode: null,
  deltaUs: 0,
  baseStartUs: 0,
  baseInUs: 0,
  baseOutUs: 0,
  baseTrack: 0,
  track: 0,
}

type Range = { id: string; startUs: number; endUs: number }

export type RangeDrag = {
  id: string
  mode: LaneDragMode | null
  deltaUs: number
  baseStartUs: number
  baseEndUs: number
  guideUs: number | null
}

export const IDLE_RANGE_DRAG: RangeDrag = {
  id: '',
  mode: null,
  deltaUs: 0,
  baseStartUs: 0,
  baseEndUs: 0,
  guideUs: null,
}

export const MAX_PICTURE_STRETCH = 1.1

export const pictureMargin = (width: number, zooming: boolean) => {
  'worklet'
  return Math.ceil((width / 2) * (zooming ? MAX_PICTURE_STRETCH - 1 : 1))
}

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

export const insideRanges = (ranges: readonly number[], timeUs: number) => {
  'worklet'
  for (let index = 0; index < ranges.length; index += 2)
    if (timeUs >= ranges[index]! && timeUs <= ranges[index + 1]!) return true
  return false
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

export const laneAt = (y: number, layout: TimelineLayout): Lane => {
  'worklet'
  if (y >= layout.textTop - LANE_GAP / 2) return 'text'
  if (y >= layout.filterTop - LANE_GAP / 2) return 'filter'
  if (y >= layout.audioTop - LANE_GAP / 2) return 'audio'
  if (y >= OVERLAY_TOP - LANE_GAP / 2) return 'overlay'
  return 'track'
}

export const hitLaneItem = (
  x: number,
  left: number,
  right: number
): LaneDragMode | null => {
  'worklet'
  const edge = hitTrimHandle(x, left, right)
  if (edge && (x < left + HANDLE_WIDTH || x > right - HANDLE_WIDTH)) return edge
  return x >= left && x <= right ? 'move' : null
}

const isDraggedSpan = (clip: Span, drag: SpanDrag) => {
  'worklet'
  return (
    clip.id === drag.id &&
    clip.startUs === drag.baseStartUs &&
    clip.inUs === drag.baseInUs &&
    clip.outUs === drag.baseOutUs &&
    clip.track === drag.baseTrack
  )
}

const appliedSpanDeltaUs = (clip: Span, drag: SpanDrag) => {
  'worklet'
  return isDraggedSpan(clip, drag) ? drag.deltaUs : 0
}

export const spanTrack = (clip: Span, drag: SpanDrag) => {
  'worklet'
  return drag.mode === 'move' && isDraggedSpan(clip, drag)
    ? drag.track
    : clip.track
}

export const spanStartUs = (clip: Span, drag: SpanDrag) => {
  'worklet'
  return drag.mode === 'end'
    ? clip.startUs
    : clip.startUs + appliedSpanDeltaUs(clip, drag)
}

export const restingEndUs = (clip: Span) => {
  'worklet'
  return (
    clip.startUs +
    Math.floor(
      ((clip.outUs - clip.inUs) * 100) / Math.round((clip.speed ?? 1) * 100)
    )
  )
}

export const spanEndUs = (clip: Span, drag: SpanDrag) => {
  'worklet'
  const endUs = restingEndUs(clip)
  return drag.mode === 'start' ? endUs : endUs + appliedSpanDeltaUs(clip, drag)
}

const appliedRangeDeltaUs = (range: Range, drag: RangeDrag) => {
  'worklet'
  return range.id === drag.id &&
    range.startUs === drag.baseStartUs &&
    range.endUs === drag.baseEndUs
    ? drag.deltaUs
    : 0
}

export const rangeStartUs = (range: Range, drag: RangeDrag) => {
  'worklet'
  return drag.mode === 'end'
    ? range.startUs
    : range.startUs + appliedRangeDeltaUs(range, drag)
}

export const rangeEndUs = (range: Range, drag: RangeDrag) => {
  'worklet'
  return drag.mode === 'start'
    ? range.endUs
    : range.endUs + appliedRangeDeltaUs(range, drag)
}

export const SNAP_PX = 8

export const snapDeltaUs = (
  deltaUs: number,
  mode: LaneDragMode,
  startUs: number,
  endUs: number,
  markersUs: readonly number[],
  thresholdUs: number
) => {
  'worklet'
  const shiftUs = markersUs.reduce((bestUs, markerUs) => {
    const fromStartUs = mode === 'end' ? Infinity : markerUs - startUs - deltaUs
    const fromEndUs = mode === 'start' ? Infinity : markerUs - endUs - deltaUs
    const candidateUs =
      Math.abs(fromStartUs) <= Math.abs(fromEndUs) ? fromStartUs : fromEndUs
    return Math.abs(candidateUs) < Math.abs(bestUs) ? candidateUs : bestUs
  }, Infinity)
  return Math.abs(shiftUs) <= thresholdUs ? deltaUs + shiftUs : deltaUs
}

export const clipBound = (
  clips: readonly Pick<PlacedClip, 'startUs' | 'endUs'>[],
  timeUs: number,
  edge: 'startUs' | 'endUs'
) => {
  'worklet'
  let low = 0
  let high = clips.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (clips[mid]![edge] < timeUs) low = mid + 1
    else high = mid
  }
  return low
}

export const clipEdgeNearUs = (
  timeUs: number,
  clips: readonly { startUs: number; endUs: number }[],
  thresholdUs: number
) => {
  'worklet'
  const first = Math.max(0, clipBound(clips, timeUs, 'endUs') - 1)
  let edgeUs = Infinity
  for (let index = first; index < clips.length; index++) {
    const clip = clips[index]!
    const nearUs =
      Math.abs(clip.startUs - timeUs) <= Math.abs(clip.endUs - timeUs)
        ? clip.startUs
        : clip.endUs
    if (Math.abs(nearUs - timeUs) < Math.abs(edgeUs - timeUs)) edgeUs = nearUs
    if (clip.startUs >= timeUs) break
  }
  return Math.abs(edgeUs - timeUs) <= thresholdUs ? edgeUs : null
}

export type EdgeSnap = 'free' | 'snapped' | number

export const edgeSnapState = (
  previous: EdgeSnap,
  edgeUs: number | null
): EdgeSnap => {
  'worklet'
  if (edgeUs === null) return 'free'
  return edgeUs === previous ? previous : 'snapped'
}

const FIT_FRACTION = 0.9

export const fitPxPerSecond = (width: number, durationUs: number) => {
  'worklet'
  if (width <= 0 || durationUs <= 0) return DEFAULT_PX_PER_SECOND
  return clamp(
    (width * FIT_FRACTION * 1_000_000) / durationUs,
    MIN_PX_PER_SECOND,
    DEFAULT_PX_PER_SECOND
  )
}

export const EDGE_SCROLL_ZONE = 56
export const EDGE_SCROLL_PX_PER_SECOND = 900
const EDGE_SCROLL_MAX_FRAME_MS = 32

export const edgePush = (x: number, width: number) => {
  'worklet'
  if (x < EDGE_SCROLL_ZONE)
    return Math.max(-1, (x - EDGE_SCROLL_ZONE) / EDGE_SCROLL_ZONE)
  if (x > width - EDGE_SCROLL_ZONE)
    return Math.min(1, (x - width + EDGE_SCROLL_ZONE) / EDGE_SCROLL_ZONE)
  return 0
}

export const edgeScrollPx = (x: number, width: number, elapsedMs: number) => {
  'worklet'
  return (
    (edgePush(x, width) *
      EDGE_SCROLL_PX_PER_SECOND *
      Math.min(elapsedMs, EDGE_SCROLL_MAX_FRAME_MS)) /
    1000
  )
}
