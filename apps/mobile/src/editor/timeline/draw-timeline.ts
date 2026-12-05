import {
  ClipOp,
  matchFont,
  PaintStyle,
  Skia,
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
import { useMemo } from 'react'
import { Platform } from 'react-native'
import type { Palette } from '@/constants/theme'
import { useColors } from '@/theme/use-theme'
import { drawFades } from '../audio/draw-fades'
import { drawMarkers } from '../beats/draw-markers'
import {
  type ClipReorder,
  clipSourceUs,
  liftedIndex,
  reorderShiftUs,
} from '../timing/timing-geometry'
import {
  drawTransitions,
  makeTransitionPaints,
} from '../transitions/draw-transitions'
import type { AssetThumbnails } from '../use-thumbnails'
import {
  AUDIO_HEIGHT,
  type SpanDrag,
  spanEndUs,
  spanStartUs,
  CLIP_GAP,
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

export type TimelineFrame = {
  width: number
  layout: TimelineLayout
  viewUs: number
  pxPerSecond: number
  clips: PlacedClip[]
  thumbnails: Record<string, AssetThumbnails>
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
  audioRows: readonly number[]
  selectedAudioIndex: number
  audioDrag: SpanDrag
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
}

type TimelinePaints = ReturnType<typeof makePaints>

export const useTimelinePaints = () => {
  const colors = useColors()
  return useMemo(() => makePaints(colors), [colors])
}

const makePaints = (colors: Palette) => {
  const clip = Skia.Paint()
  clip.setColor(Skia.Color(colors.clip))
  const selection = Skia.Paint()
  selection.setColor(Skia.Color(colors.selection))
  selection.setStyle(PaintStyle.Stroke)
  selection.setStrokeWidth(3)
  const handle = Skia.Paint()
  handle.setColor(Skia.Color(colors.selection))
  const grip = Skia.Paint()
  grip.setColor(Skia.Color(colors.background))
  const audio = Skia.Paint()
  audio.setColor(Skia.Color(colors.audioLane))
  const laneEdge = Skia.Paint()
  laneEdge.setColor(Skia.Color(colors.background))
  laneEdge.setStyle(PaintStyle.Stroke)
  laneEdge.setStrokeWidth(1)
  const text = Skia.Paint()
  text.setColor(Skia.Color(colors.textLane))
  const overlay = Skia.Paint()
  overlay.setColor(Skia.Color(colors.overlayLane))
  const filter = Skia.Paint()
  filter.setColor(Skia.Color(colors.filterLane))
  const label = Skia.Paint()
  label.setColor(Skia.Color(colors.laneLabel))
  label.setAntiAlias(true)
  const playhead = Skia.Paint()
  playhead.setColor(Skia.Color(colors.playhead))
  const snapGuide = Skia.Paint()
  snapGuide.setColor(Skia.Color(colors.selection))
  const filterMark = Skia.Paint()
  filterMark.setColor(Skia.Color(colors.primary))
  const keyframe = Skia.Paint()
  keyframe.setColor(Skia.Color(colors.selection))
  const activeKeyframe = Skia.Paint()
  activeKeyframe.setColor(Skia.Color(colors.keyframe))
  const fade = Skia.Paint()
  fade.setColor(Skia.Color(colors.laneLabel))
  fade.setStyle(PaintStyle.Stroke)
  fade.setStrokeWidth(1.5)
  fade.setAntiAlias(true)
  const marker = Skia.Paint()
  marker.setColor(Skia.Color(colors.primary))
  marker.setAntiAlias(true)
  const reverseShade = Skia.Paint()
  reverseShade.setColor(Skia.Color(colors.background))
  reverseShade.setAlphaf(0.6)
  const reverseBar = Skia.Paint()
  reverseBar.setColor(Skia.Color(colors.primary))
  const textAnimation = Skia.Paint()
  textAnimation.setColor(Skia.Color(colors.laneAccent))
  textAnimation.setStrokeWidth(TEXT_ANIMATION_BAR)
  const rect = Skia.XYWHRect(0, 0, 0, 0)
  return {
    background: Skia.Color(colors.background),
    clip,
    selection,
    handle,
    grip,
    audio,
    laneEdge,
    text,
    overlay,
    filter,
    label,
    labelFont: matchFont({
      fontFamily: Platform.select({ ios: 'Helvetica', default: 'sans-serif' }),
      fontSize: LABEL_SIZE,
    }),
    playhead,
    snapGuide,
    filterMark,
    keyframe,
    activeKeyframe,
    fade,
    marker,
    reverseShade,
    reverseBar,
    textAnimation,
    transition: makeTransitionPaints(colors),
    image: Skia.Paint(),
    recorder: Skia.PictureRecorder(),
    bounds: Skia.XYWHRect(0, 0, 0, 0),
    rect,
    src: Skia.XYWHRect(0, 0, 0, 0),
    clipShape: { rect, rx: RADIUS, ry: RADIUS },
    handleShape: { rect, rx: HANDLE_RADIUS, ry: HANDLE_RADIUS },
    gripShape: { rect, rx: GRIP_WIDTH / 2, ry: GRIP_WIDTH / 2 },
    keyframeShape: Skia.XYWHRect(
      -KEYFRAME_SIZE / 2,
      -KEYFRAME_SIZE / 2,
      KEYFRAME_SIZE,
      KEYFRAME_SIZE
    ),
  }
}

const RADIUS = 6
const LABEL_SIZE = 11
const LABEL_INSET = 6
const TEXT_ANIMATION_BAR = 3
const HANDLE_RADIUS = 4
const GRIP_WIDTH = 3
const GRIP_HEIGHT = 18
const FILTER_MARK_RADIUS = 3
const FILTER_MARK_INSET = 7
const THUMB_INSET = 3
const KEYFRAME_SIZE = 8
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
      frame.paints.overlay,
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
    const left = originX + usToPx(spanStartUs(clip, frame.audioDrag), scale)
    const right = originX + usToPx(spanEndUs(clip, frame.audioDrag), scale)
    const top = rowTop(
      frame.layout.audioTop,
      AUDIO_HEIGHT,
      frame.audioRows[index] ?? 0
    )
    drawLaneItem(
      canvas,
      frame,
      left,
      right,
      top,
      AUDIO_HEIGHT,
      frame.paints.audio,
      index === frame.selectedAudioIndex
    )
    if (right >= 0 && left <= frame.width)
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
  const thumbs = frame.thumbnails[clip.assetId]
  if (thumbs && thumbs.images.length > 0) {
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
      drawCover(
        canvas,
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
    frame.paints.fade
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

export const drawTimeline = (canvas: SkCanvas, frame: TimelineFrame) => {
  'worklet'
  const originX = frame.width / 2 - usToPx(frame.viewUs, frame.pxPerSecond)
  const top = TRACK_TOP
  canvas.drawColor(frame.paints.background)

  const lifted = liftedIndex(frame.reorder, frame.clips)
  frame.clips.forEach((_, index) => {
    if (index !== lifted) drawClip(canvas, frame, originX, index)
  })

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

  frame.paints.rect.setXYWH(frame.width / 2 - 1, 0, 2, frame.layout.height)
  canvas.drawRect(frame.paints.rect, frame.paints.playhead)
}
