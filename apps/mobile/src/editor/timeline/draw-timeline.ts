import {
  ClipOp,
  type SkCanvas,
  type SkImage,
  type SkPaint,
} from '@shopify/react-native-skia'
import {
  type AudioClip,
  type FilterSegment,
  KEYFRAME_SNAP_US,
  type Overlay,
  type PlacedClip,
  type TextOverlay,
  type TrimEdge,
} from '@trimo/core'
import { drawFades } from '../audio/draw-fades'
import { drawMarkers } from '../beats/draw-markers'
import {
  type ClipReorder,
  clipSourceUs,
  liftedIndex,
  reorderShiftUs,
} from '../timing/timing-geometry'
import { drawTransitions } from '../transitions/draw-transitions'
import type { AssetThumbnails } from '../use-thumbnails'
import { sourcePlacement } from '../waveform/bars'
import { drawWaveform } from '../waveform/draw-waveform'
import { drawClipDuration } from './draw-clip-duration'
import { drawRuler } from './draw-ruler'
import { drawUnavailable } from './draw-unavailable'
import {
  AUDIO_HEIGHT,
  type SpanDrag,
  spanTrack,
  spanEndUs,
  spanStartUs,
  CLIP_GAP,
  clipBound,
  pxToUs,
  FILTER_HEIGHT,
  HANDLE_WIDTH,
  OVERLAY_HEIGHT,
  OVERLAY_TOP,
  type RangeDrag,
  rangeEndUs,
  rangeStartUs,
  TEXT_HEIGHT,
  type TimelineLayout,
  TRACK_HEIGHT,
  TRACK_TOP,
  type TrimShift,
  trimShiftUs,
  usToPx,
} from './geometry'
import { rowTop } from './lane-rows'
import { animationInUs, animationOutUs } from './text-animation'
import {
  GRIP_WIDTH,
  KEYFRAME_SIZE,
  LABEL_SIZE,
  RADIUS,
  TEXT_ANIMATION_BAR,
  type TimelinePaints,
} from './timeline-paints'
import type { ThumbnailDetail } from './use-thumbnail-detail'

export type TimelineFrame = {
  width: number
  layout: TimelineLayout
  viewUs: number
  windowed: boolean
  fps: number
  durationUs: number
  pxPerSecond: number
  clips: PlacedClip[]
  thumbnails: Record<string, AssetThumbnails>
  detail: Record<string, ThumbnailDetail>
  unavailable: Readonly<Record<string, true>>
  selectedIndex: number
  selectedCutIndex: number
  trim: TrimShift
  reorder: ClipReorder
  reversing: Readonly<Record<string, number>>
  cuttingOut: Readonly<Record<string, number>>
  overlays: readonly (Overlay & { endUs: number })[]
  overlayRows: readonly number[]
  selectedOverlayIndex: number
  overlayDrag: RangeDrag
  audioClips: readonly AudioClip[]
  selectedAudioIndex: number
  audioDrag: SpanDrag
  waveforms: Readonly<Record<string, Uint8Array[]>>
  texts: readonly TextOverlay[]
  textRows: readonly number[]
  selectedTextIndex: number
  textDrag: RangeDrag
  filters: readonly FilterSegment[]
  filterLabels: readonly string[]
  selectedFilterIndex: number
  filterDrag: RangeDrag
  markersUs: readonly number[]
  paints: TimelinePaints
  durationLabel: { text: string; width: number }
}

const LABEL_INSET = 6
const GRIP_HEIGHT = 18
const FILTER_MARK_RADIUS = 3
const FILTER_MARK_INSET = 7
const THUMB_INSET = 3
const LIFT_PX = 6
const REVERSE_BAR_HEIGHT = 4

const drawCover = (
  canvas: SkCanvas,
  image: SkImage,
  x: number,
  y: number,
  size: number,
  paints: TimelinePaints
) => {
  'worklet'
  const width = image.width()
  const height = image.height()
  const side = Math.min(width, height)
  paints.src.setXYWH((width - side) / 2, (height - side) / 2, side, side)
  paints.rect.setXYWH(x, y, size, size)
  canvas.drawImageRect(image, paints.src, paints.rect, paints.image)
}

const drawHandle = (
  canvas: SkCanvas,
  x: number,
  top: number,
  height: number,
  paints: TimelinePaints
) => {
  'worklet'
  const gripHeight = Math.min(GRIP_HEIGHT, height / 2)
  paints.rect.setXYWH(x, top, HANDLE_WIDTH, height)
  canvas.drawRRect(paints.handleShape, paints.handle)
  paints.rect.setXYWH(
    x + (HANDLE_WIDTH - GRIP_WIDTH) / 2,
    top + (height - gripHeight) / 2,
    GRIP_WIDTH,
    gripHeight
  )
  canvas.drawRRect(paints.gripShape, paints.grip)
}

const clipEdgePx = (
  frame: TimelineFrame,
  originX: number,
  index: number,
  side: TrimEdge
) => {
  'worklet'
  const clip = frame.clips[index]!
  const us = side === 'start' ? clip.startUs : clip.endUs
  return (
    originX +
    usToPx(
      us +
        trimShiftUs(frame.trim, index, side) +
        reorderShiftUs(frame.reorder, frame.clips, index),
      frame.pxPerSecond
    ) -
    (side === 'end' ? CLIP_GAP : 0)
  )
}

const drawLaneItem = (
  canvas: SkCanvas,
  frame: TimelineFrame,
  left: number,
  right: number,
  top: number,
  height: number,
  fill: SkPaint,
  selected: boolean
) => {
  'worklet'
  if (right < 0 || left > frame.width) return
  frame.paints.rect.setXYWH(left, top, right - left, height)
  canvas.drawRRect(frame.paints.clipShape, fill)
  canvas.drawRRect(
    frame.paints.clipShape,
    selected ? frame.paints.selection : frame.paints.laneEdge
  )
  if (!selected) return
  drawHandle(canvas, left - HANDLE_WIDTH, top, height, frame.paints)
  drawHandle(canvas, right, top, height, frame.paints)
}

const drawKeyframes = (
  canvas: SkCanvas,
  frame: TimelineFrame,
  originX: number,
  anchorUs: number,
  item: { left: number; right: number; top: number; height: number },
  keyframes: readonly { offsetUs: number }[]
) => {
  'worklet'
  const centerY = item.top + item.height / 2
  const rect = frame.paints.keyframeShape
  keyframes.forEach((keyframe) => {
    const timeUs = anchorUs + keyframe.offsetUs
    const x = originX + usToPx(timeUs, frame.pxPerSecond)
    if (x < item.left || x > item.right) return
    canvas.save()
    canvas.translate(x, centerY)
    canvas.rotate(45, 0, 0)
    canvas.drawRect(
      rect,
      Math.abs(timeUs - frame.viewUs) <= KEYFRAME_SNAP_US
        ? frame.paints.activeKeyframe
        : frame.paints.keyframe
    )
    canvas.drawRect(rect, frame.paints.laneEdge)
    canvas.restore()
  })
}

const drawJobProgress = (
  canvas: SkCanvas,
  frame: TimelineFrame,
  rect: { left: number; right: number; top: number; height: number },
  progress: number
) => {
  'worklet'
  const width = rect.right - rect.left
  frame.paints.rect.setXYWH(rect.left, rect.top, width, rect.height)
  canvas.drawRect(frame.paints.rect, frame.paints.reverseShade)
  frame.paints.rect.setXYWH(
    rect.left,
    rect.top + rect.height - REVERSE_BAR_HEIGHT,
    width * Math.min(Math.max(progress, 0), 1),
    REVERSE_BAR_HEIGHT
  )
  canvas.drawRect(frame.paints.rect, frame.paints.reverseBar)
}

const drawOverlays = (
  canvas: SkCanvas,
  frame: TimelineFrame,
  originX: number
) => {
  'worklet'
  const scale = frame.pxPerSecond
  const side = OVERLAY_HEIGHT - 2 * THUMB_INSET
  frame.overlays.forEach((overlay, index) => {
    const gone = frame.unavailable[overlay.assetId]
    const left =
      originX + usToPx(rangeStartUs(overlay, frame.overlayDrag), scale)
    const right =
      originX + usToPx(rangeEndUs(overlay, frame.overlayDrag), scale)
    const top = rowTop(
      OVERLAY_TOP,
      OVERLAY_HEIGHT,
      frame.overlayRows[index] ?? 0
    )
    drawLaneItem(
      canvas,
      frame,
      left,
      right,
      top,
      OVERLAY_HEIGHT,
      gone ? frame.paints.unavailable.fill : frame.paints.overlay,
      index === frame.selectedOverlayIndex
    )
    if (index === frame.selectedOverlayIndex)
      drawKeyframes(
        canvas,
        frame,
        originX,
        frame.overlayDrag.mode === 'move'
          ? rangeStartUs(overlay, frame.overlayDrag)
          : overlay.startUs,
        { left, right, top, height: OVERLAY_HEIGHT },
        overlay.keyframes
      )
    if (right < 0 || left > frame.width) return
    if (gone) {
      frame.paints.rect.setXYWH(left, top, right - left, OVERLAY_HEIGHT)
      drawUnavailable(
        canvas,
        frame.paints.rect,
        frame.width,
        frame.paints.unavailable
      )
      return
    }
    const thumbs = frame.thumbnails[overlay.assetId]
    const thumb =
      thumbs && right - left >= OVERLAY_HEIGHT
        ? thumbs.images[
            Math.min(
              Math.floor(overlay.inUs / thumbs.stepUs),
              thumbs.images.length - 1
            )
          ]
        : undefined
    if (thumb)
      drawCover(
        canvas,
        thumb,
        left + THUMB_INSET,
        top + THUMB_INSET,
        side,
        frame.paints
      )
    const progress = frame.cuttingOut[overlay.id]
    if (progress !== undefined)
      drawJobProgress(
        canvas,
        frame,
        { left, right, top, height: OVERLAY_HEIGHT },
        progress
      )
  })
}

const drawTextAnimation = (
  canvas: SkCanvas,
  frame: TimelineFrame,
  text: TextOverlay,
  left: number,
  right: number,
  top: number
) => {
  'worklet'
  if (right < 0 || left > frame.width) return
  const y = top + TEXT_HEIGHT - TEXT_ANIMATION_BAR - 2
  const inner = right - left - RADIUS * 2
  const inPx = Math.min(inner, usToPx(animationInUs(text), frame.pxPerSecond))
  const outPx = Math.min(inner, usToPx(animationOutUs(text), frame.pxPerSecond))
  if (inPx > 0)
    canvas.drawLine(
      left + RADIUS,
      y,
      left + RADIUS + inPx,
      y,
      frame.paints.textAnimation
    )
  if (outPx > 0)
    canvas.drawLine(
      right - RADIUS - outPx,
      y,
      right - RADIUS,
      y,
      frame.paints.textAnimation
    )
}

const drawLanes = (canvas: SkCanvas, frame: TimelineFrame, originX: number) => {
  'worklet'
  const scale = frame.pxPerSecond
  frame.audioClips.forEach((clip, index) => {
    const gone = frame.unavailable[clip.assetId]
    const left = originX + usToPx(spanStartUs(clip, frame.audioDrag), scale)
    const right = originX + usToPx(spanEndUs(clip, frame.audioDrag), scale)
    const top = rowTop(
      frame.layout.audioTop,
      AUDIO_HEIGHT,
      spanTrack(clip, frame.audioDrag)
    )
    drawLaneItem(
      canvas,
      frame,
      left,
      right,
      top,
      AUDIO_HEIGHT,
      gone ? frame.paints.unavailable.fill : frame.paints.audio,
      index === frame.selectedAudioIndex
    )
    if (right < 0 || left > frame.width) return
    if (gone) {
      frame.paints.rect.setXYWH(left, top, right - left, AUDIO_HEIGHT)
      drawUnavailable(
        canvas,
        frame.paints.rect,
        frame.width,
        frame.paints.unavailable
      )
      return
    }
    drawWaveform(
      canvas,
      frame.waveforms[clip.assetId],
      sourcePlacement(clip, frame.audioDrag, originX, scale),
      { left, right, top, height: AUDIO_HEIGHT, viewWidth: frame.width },
      frame.paints.waveBuilder,
      frame.paints.wave
    )
    drawFades(
      canvas,
      left,
      right,
      top,
      AUDIO_HEIGHT,
      clip,
      scale,
      frame.paints.fade
    )
  })
  frame.texts.forEach((text, index) => {
    const left = originX + usToPx(rangeStartUs(text, frame.textDrag), scale)
    const right = originX + usToPx(rangeEndUs(text, frame.textDrag), scale)
    const top = rowTop(
      frame.layout.textTop,
      TEXT_HEIGHT,
      frame.textRows[index] ?? 0
    )
    drawLaneItem(
      canvas,
      frame,
      left,
      right,
      top,
      TEXT_HEIGHT,
      frame.paints.text,
      index === frame.selectedTextIndex
    )
    drawTextAnimation(canvas, frame, text, left, right, top)
    if (index === frame.selectedTextIndex)
      drawKeyframes(
        canvas,
        frame,
        originX,
        frame.textDrag.mode === 'move'
          ? rangeStartUs(text, frame.textDrag)
          : text.startUs,
        { left, right, top, height: TEXT_HEIGHT },
        text.keyframes
      )
  })
}

const drawFilterLabel = (
  canvas: SkCanvas,
  frame: Pick<TimelineFrame, 'width' | 'layout' | 'filterLabels' | 'paints'>,
  left: number,
  right: number,
  index: number
) => {
  'worklet'
  if (right < 0 || left > frame.width) return
  frame.paints.rect.setXYWH(
    left + LABEL_INSET,
    frame.layout.filterTop,
    right - left - LABEL_INSET * 2,
    FILTER_HEIGHT
  )
  canvas.save()
  canvas.clipRect(frame.paints.rect, ClipOp.Intersect, true)
  canvas.drawText(
    frame.filterLabels[index] ?? '',
    Math.max(left, 0) + LABEL_INSET,
    frame.layout.filterTop + (FILTER_HEIGHT + LABEL_SIZE * 0.7) / 2,
    frame.paints.label,
    frame.paints.labelFont
  )
  canvas.restore()
}

const drawFilter = (
  canvas: SkCanvas,
  frame: TimelineFrame,
  originX: number,
  index: number
) => {
  'worklet'
  const filter = frame.filters[index]!
  const left =
    originX + usToPx(rangeStartUs(filter, frame.filterDrag), frame.pxPerSecond)
  const right =
    originX + usToPx(rangeEndUs(filter, frame.filterDrag), frame.pxPerSecond)
  drawLaneItem(
    canvas,
    frame,
    left,
    right,
    frame.layout.filterTop,
    FILTER_HEIGHT,
    frame.paints.filter,
    index === frame.selectedFilterIndex
  )
  if (!frame.windowed) drawFilterLabel(canvas, frame, left, right, index)
}

const drawFilters = (
  canvas: SkCanvas,
  frame: TimelineFrame,
  originX: number
) => {
  'worklet'
  frame.filters.forEach((_, index) => {
    if (index !== frame.selectedFilterIndex)
      drawFilter(canvas, frame, originX, index)
  })
  if (frame.filters[frame.selectedFilterIndex])
    drawFilter(canvas, frame, originX, frame.selectedFilterIndex)
}

const drawClip = (
  canvas: SkCanvas,
  frame: TimelineFrame,
  originX: number,
  index: number
) => {
  'worklet'
  const clip = frame.clips[index]!
  const top = TRACK_TOP
  const left = clipEdgePx(frame, originX, index, 'start')
  const right = clipEdgePx(frame, originX, index, 'end')
  if (right < 0 || left > frame.width) return
  frame.paints.rect.setXYWH(left, top, right - left, TRACK_HEIGHT)
  canvas.save()
  canvas.clipRRect(frame.paints.clipShape, ClipOp.Intersect, true)
  canvas.drawRRect(frame.paints.clipShape, frame.paints.clip)
  const gone = frame.unavailable[clip.assetId]
  if (gone)
    drawUnavailable(
      canvas,
      frame.paints.rect,
      frame.width,
      frame.paints.unavailable
    )
  const thumbs = frame.thumbnails[clip.assetId]
  const detail = frame.detail[clip.assetId]
  if (!gone && thumbs && thumbs.images.length > 0) {
    const startShiftUs =
      index === frame.trim.index ? trimShiftUs(frame.trim, index, 'start') : 0
    const tileUs = (TRACK_HEIGHT * 1_000_000) / frame.pxPerSecond
    const originUs = clip.reversed
      ? -clip.outUs / clip.speed
      : clip.inUs / clip.speed
    const gridLeft = left - usToPx(startShiftUs + originUs, frame.pxPerSecond)
    const firstTile = Math.floor((Math.max(left, 0) - gridLeft) / TRACK_HEIGHT)
    const lastTile = Math.ceil(
      (Math.min(right, frame.width) - gridLeft) / TRACK_HEIGHT
    )
    for (let tile = firstTile; tile < lastTile; tile++) {
      const sourceUs = clipSourceUs(clip, tile * tileUs - originUs)
      const thumb = Math.min(
        Math.max(Math.floor(sourceUs / thumbs.stepUs), 0),
        thumbs.images.length - 1
      )
      const close = detail
        ? Math.floor((sourceUs - detail.startUs) / detail.stepUs)
        : -1
      drawCover(
        canvas,
        (close >= 0 ? detail?.images[close] : undefined) ??
          thumbs.images[thumb]!,
        gridLeft + tile * TRACK_HEIGHT,
        top,
        TRACK_HEIGHT,
        frame.paints
      )
    }
  }
  if (clip.filter !== null)
    canvas.drawCircle(
      left + FILTER_MARK_INSET,
      top + FILTER_MARK_INSET,
      FILTER_MARK_RADIUS,
      frame.paints.filterMark
    )
  drawFades(
    canvas,
    left,
    right,
    top,
    TRACK_HEIGHT,
    clip,
    frame.pxPerSecond,
    frame.paints.clipFade
  )
  const progress = frame.reversing[clip.id]
  if (progress !== undefined)
    drawJobProgress(
      canvas,
      frame,
      { left, right, top: TRACK_TOP, height: TRACK_HEIGHT },
      progress
    )
  canvas.restore()
}

export const drawPlayhead = (
  canvas: SkCanvas,
  width: number,
  height: number,
  paints: TimelinePaints
) => {
  'worklet'
  paints.rect.setXYWH(width / 2 - 1, 0, 2, height)
  canvas.drawRect(paints.rect, paints.playhead)
}

export const drawTimeline = (canvas: SkCanvas, frame: TimelineFrame) => {
  'worklet'
  const originX = frame.width / 2 - usToPx(frame.viewUs, frame.pxPerSecond)
  const top = TRACK_TOP
  canvas.drawColor(frame.paints.background)
  drawRuler(canvas, frame, originX)

  const lifted = liftedIndex(frame.reorder, frame.clips)
  const shifted = lifted >= 0 || frame.trim.deltaUs !== 0
  const radiusUs = pxToUs(frame.width / 2 + 1, frame.pxPerSecond)
  const first = shifted
    ? 0
    : clipBound(frame.clips, frame.viewUs - radiusUs, 'endUs')
  const limit = shifted
    ? frame.clips.length
    : clipBound(frame.clips, frame.viewUs + radiusUs, 'startUs')
  for (let index = first; index < limit; index++) {
    if (index !== lifted) drawClip(canvas, frame, originX, index)
  }

  if (lifted >= 0) {
    canvas.save()
    canvas.translate(0, -LIFT_PX)
    drawClip(canvas, frame, originX, lifted)
    const left = clipEdgePx(frame, originX, lifted, 'start')
    const right = clipEdgePx(frame, originX, lifted, 'end')
    frame.paints.rect.setXYWH(left, TRACK_TOP, right - left, TRACK_HEIGHT)
    canvas.drawRRect(frame.paints.clipShape, frame.paints.selection)
    canvas.restore()
  } else if (frame.clips[frame.selectedIndex]) {
    const left = clipEdgePx(frame, originX, frame.selectedIndex, 'start')
    const right = clipEdgePx(frame, originX, frame.selectedIndex, 'end')
    frame.paints.rect.setXYWH(left, top, right - left, TRACK_HEIGHT)
    canvas.drawRRect(frame.paints.clipShape, frame.paints.selection)
    drawHandle(canvas, left - HANDLE_WIDTH, top, TRACK_HEIGHT, frame.paints)
    drawHandle(canvas, right, top, TRACK_HEIGHT, frame.paints)
    const selected = frame.clips[frame.selectedIndex]!
    drawKeyframes(
      canvas,
      frame,
      originX,
      selected.startUs,
      {
        left,
        right,
        top: top + TRACK_HEIGHT - KEYFRAME_SIZE * 2,
        height: KEYFRAME_SIZE * 2,
      },
      selected.keyframes
    )
  }

  if (lifted < 0)
    drawTransitions(canvas, {
      first,
      limit,
      clips: frame.clips,
      width: frame.width,
      selectedIndex: frame.selectedIndex,
      selectedCutIndex: frame.selectedCutIndex,
      paints: frame.paints.transition,
      edgePx: (index, side) => clipEdgePx(frame, originX, index, side),
    })

  drawOverlays(canvas, frame, originX)
  drawLanes(canvas, frame, originX)
  drawFilters(canvas, frame, originX)
  drawMarkers(
    canvas,
    frame.markersUs,
    originX,
    frame.width,
    frame.pxPerSecond,
    frame.paints.marker
  )

  const guideUs = frame.textDrag.mode
    ? frame.textDrag.guideUs
    : frame.filterDrag.mode
      ? frame.filterDrag.guideUs
      : frame.overlayDrag.mode
        ? frame.overlayDrag.guideUs
        : null
  if (guideUs !== null) {
    const x = originX + usToPx(guideUs, frame.pxPerSecond)
    frame.paints.rect.setXYWH(x - 0.75, 0, 1.5, frame.layout.height)
    canvas.drawRect(frame.paints.rect, frame.paints.snapGuide)
  }

  if (!frame.windowed) {
    if (lifted < 0) drawClipDuration(canvas, frame)
    drawPlayhead(canvas, frame.width, frame.layout.height, frame.paints)
  }
}

type TimelineOverlay = Pick<
  TimelineFrame,
  | 'width'
  | 'layout'
  | 'viewUs'
  | 'pxPerSecond'
  | 'filters'
  | 'filterLabels'
  | 'paints'
  | 'clips'
  | 'selectedIndex'
  | 'trim'
  | 'durationLabel'
>

export const drawTimelineOverlay = (
  canvas: SkCanvas,
  frame: TimelineOverlay
) => {
  'worklet'
  const originX = frame.width / 2 - usToPx(frame.viewUs, frame.pxPerSecond)
  drawClipDuration(canvas, frame)
  frame.filters.forEach((filter, index) =>
    drawFilterLabel(
      canvas,
      frame,
      originX + usToPx(filter.startUs, frame.pxPerSecond),
      originX + usToPx(filter.endUs, frame.pxPerSecond),
      index
    )
  )
  drawPlayhead(canvas, frame.width, frame.layout.height, frame.paints)
}
