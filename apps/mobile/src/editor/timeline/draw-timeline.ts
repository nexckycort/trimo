import {
  ClipOp,
  PaintStyle,
  Skia,
  type SkCanvas,
  type SkImage,
  type SkPaint,
} from '@shopify/react-native-skia'
import type { AudioClip, PlacedClip, TrimEdge } from '@trimo/core'
import { useMemo } from 'react'
import { Colors } from '@/constants/theme'
import type { AssetThumbnails } from '../use-thumbnails'
import {
  AUDIO_HEIGHT,
  AUDIO_TOP,
  type AudioDrag,
  audioEndUs,
  audioStartUs,
  CLIP_GAP,
  HANDLE_WIDTH,
  TRACK_HEIGHT,
  TRACK_TOP,
  type TrimShift,
  trimShiftUs,
  usToPx,
} from './geometry'

export type TimelineFrame = {
  width: number
  height: number
  viewUs: number
  showPlayhead: boolean
  pxPerSecond: number
  clips: PlacedClip[]
  thumbnails: Record<string, AssetThumbnails>
  selectedIndex: number
  trim: TrimShift
  audioClips: readonly AudioClip[]
  selectedAudioIndex: number
  audioDrag: AudioDrag
  paints: TimelinePaints
}

type TimelinePaints = ReturnType<typeof makePaints>

export const useTimelinePaints = () => useMemo(() => makePaints(), [])

const makePaints = () => {
  const clip = Skia.Paint()
  clip.setColor(Skia.Color(Colors.clip))
  const selection = Skia.Paint()
  selection.setColor(Skia.Color(Colors.clipSelected))
  selection.setStyle(PaintStyle.Stroke)
  selection.setStrokeWidth(3)
  const handle = Skia.Paint()
  handle.setColor(Skia.Color(Colors.clipSelected))
  const grip = Skia.Paint()
  grip.setColor(Skia.Color(Colors.background))
  const audio = Skia.Paint()
  audio.setColor(Skia.Color(Colors.audioClip))
  const audioEdge = Skia.Paint()
  audioEdge.setColor(Skia.Color(Colors.background))
  audioEdge.setStyle(PaintStyle.Stroke)
  audioEdge.setStrokeWidth(1)
  const playhead = Skia.Paint()
  playhead.setColor(Skia.Color(Colors.playhead))
  const filterMark = Skia.Paint()
  filterMark.setColor(Skia.Color(Colors.primary))
  return {
    background: Skia.Color(Colors.background),
    clip,
    selection,
    handle,
    grip,
    audio,
    audioEdge,
    playhead,
    filterMark,
    image: Skia.Paint(),
  }
}

const RADIUS = 6
const HANDLE_RADIUS = 4
const GRIP_WIDTH = 3
const GRIP_HEIGHT = 18
const FILTER_MARK_RADIUS = 3
const FILTER_MARK_INSET = 7

const drawCover = (
  canvas: SkCanvas,
  image: SkImage,
  x: number,
  y: number,
  paint: SkPaint
) => {
  'worklet'
  const side = Math.min(image.width(), image.height())
  const src = Skia.XYWHRect(
    (image.width() - side) / 2,
    (image.height() - side) / 2,
    side,
    side
  )
  canvas.drawImageRect(
    image,
    src,
    Skia.XYWHRect(x, y, TRACK_HEIGHT, TRACK_HEIGHT),
    paint
  )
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
  canvas.drawRRect(
    Skia.RRectXY(
      Skia.XYWHRect(x, top, HANDLE_WIDTH, height),
      HANDLE_RADIUS,
      HANDLE_RADIUS
    ),
    paints.handle
  )
  canvas.drawRRect(
    Skia.RRectXY(
      Skia.XYWHRect(
        x + (HANDLE_WIDTH - GRIP_WIDTH) / 2,
        top + (height - gripHeight) / 2,
        GRIP_WIDTH,
        gripHeight
      ),
      GRIP_WIDTH / 2,
      GRIP_WIDTH / 2
    ),
    paints.grip
  )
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
    usToPx(us + trimShiftUs(frame.trim, index, side), frame.pxPerSecond) -
    (side === 'end' ? CLIP_GAP : 0)
  )
}

const drawAudioLane = (
  canvas: SkCanvas,
  frame: TimelineFrame,
  originX: number
) => {
  'worklet'
  frame.audioClips.forEach((clip, index) => {
    const left =
      originX + usToPx(audioStartUs(clip, frame.audioDrag), frame.pxPerSecond)
    const right =
      originX + usToPx(audioEndUs(clip, frame.audioDrag), frame.pxPerSecond)
    if (right < 0 || left > frame.width) return
    const rect = Skia.RRectXY(
      Skia.XYWHRect(left, AUDIO_TOP, right - left, AUDIO_HEIGHT),
      RADIUS,
      RADIUS
    )
    canvas.drawRRect(rect, frame.paints.audio)
    canvas.drawRRect(
      rect,
      index === frame.selectedAudioIndex
        ? frame.paints.selection
        : frame.paints.audioEdge
    )
    if (index !== frame.selectedAudioIndex) return
    drawHandle(
      canvas,
      left - HANDLE_WIDTH,
      AUDIO_TOP,
      AUDIO_HEIGHT,
      frame.paints
    )
    drawHandle(canvas, right, AUDIO_TOP, AUDIO_HEIGHT, frame.paints)
  })
}

export const drawTimeline = (canvas: SkCanvas, frame: TimelineFrame) => {
  'worklet'
  const originX = frame.width / 2 - usToPx(frame.viewUs, frame.pxPerSecond)
  const top = TRACK_TOP
  canvas.drawColor(frame.paints.background)

  frame.clips.forEach((clip, index) => {
    const left = clipEdgePx(frame, originX, index, 'start')
    const right = clipEdgePx(frame, originX, index, 'end')
    if (right < 0 || left > frame.width) return
    const rect = Skia.RRectXY(
      Skia.XYWHRect(left, top, right - left, TRACK_HEIGHT),
      RADIUS,
      RADIUS
    )
    canvas.save()
    canvas.clipRRect(rect, ClipOp.Intersect, true)
    canvas.drawRRect(rect, frame.paints.clip)
    const thumbs = frame.thumbnails[clip.assetId]
    if (thumbs && thumbs.images.length > 0) {
      const inUs =
        clip.inUs +
        (index === frame.trim.index
          ? trimShiftUs(frame.trim, index, 'start')
          : 0)
      const firstTile = Math.max(0, Math.floor(-left / TRACK_HEIGHT))
      const lastTile = Math.ceil(
        (Math.min(right, frame.width) - left) / TRACK_HEIGHT
      )
      for (let tile = firstTile; tile < lastTile; tile++) {
        const x = left + tile * TRACK_HEIGHT
        const sourceUs =
          inUs + (tile * TRACK_HEIGHT * 1_000_000) / frame.pxPerSecond
        const thumb = Math.min(
          Math.floor(sourceUs / thumbs.stepUs),
          thumbs.images.length - 1
        )
        drawCover(canvas, thumbs.images[thumb]!, x, top, frame.paints.image)
      }
    }
    if (clip.filter !== null)
      canvas.drawCircle(
        left + FILTER_MARK_INSET,
        top + FILTER_MARK_INSET,
        FILTER_MARK_RADIUS,
        frame.paints.filterMark
      )
    canvas.restore()
  })

  if (frame.clips[frame.selectedIndex]) {
    const left = clipEdgePx(frame, originX, frame.selectedIndex, 'start')
    const right = clipEdgePx(frame, originX, frame.selectedIndex, 'end')
    canvas.drawRRect(
      Skia.RRectXY(
        Skia.XYWHRect(left, top, right - left, TRACK_HEIGHT),
        RADIUS,
        RADIUS
      ),
      frame.paints.selection
    )
    drawHandle(canvas, left - HANDLE_WIDTH, top, TRACK_HEIGHT, frame.paints)
    drawHandle(canvas, right, top, TRACK_HEIGHT, frame.paints)
  }

  drawAudioLane(canvas, frame, originX)

  if (frame.showPlayhead)
    canvas.drawRect(
      Skia.XYWHRect(frame.width / 2 - 1, 0, 2, frame.height),
      frame.paints.playhead
    )
}
