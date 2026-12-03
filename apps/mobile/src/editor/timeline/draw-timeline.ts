import {
  ClipOp,
  PaintStyle,
  Skia,
  type SkCanvas,
  type SkImage,
  type SkPaint,
} from '@shopify/react-native-skia'
import type { PlacedClip, TrimEdge } from '@trimo/core'
import { useMemo } from 'react'
import { Colors } from '@/constants/theme'
import type { AssetThumbnails } from '../use-thumbnails'
import {
  CLIP_GAP,
  HANDLE_WIDTH,
  TRACK_HEIGHT,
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
  const playhead = Skia.Paint()
  playhead.setColor(Skia.Color(Colors.playhead))
  return {
    background: Skia.Color(Colors.background),
    clip,
    selection,
    handle,
    grip,
    playhead,
    image: Skia.Paint(),
  }
}

const RADIUS = 6
const HANDLE_RADIUS = 4
const GRIP_WIDTH = 3
const GRIP_HEIGHT = 18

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
  paints: TimelinePaints
) => {
  'worklet'
  canvas.drawRRect(
    Skia.RRectXY(
      Skia.XYWHRect(x, top, HANDLE_WIDTH, TRACK_HEIGHT),
      HANDLE_RADIUS,
      HANDLE_RADIUS
    ),
    paints.handle
  )
  canvas.drawRRect(
    Skia.RRectXY(
      Skia.XYWHRect(
        x + (HANDLE_WIDTH - GRIP_WIDTH) / 2,
        top + (TRACK_HEIGHT - GRIP_HEIGHT) / 2,
        GRIP_WIDTH,
        GRIP_HEIGHT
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

export const drawTimeline = (canvas: SkCanvas, frame: TimelineFrame) => {
  'worklet'
  const originX = frame.width / 2 - usToPx(frame.viewUs, frame.pxPerSecond)
  const top = (frame.height - TRACK_HEIGHT) / 2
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
    drawHandle(canvas, left - HANDLE_WIDTH, top, frame.paints)
    drawHandle(canvas, right, top, frame.paints)
  }

  if (frame.showPlayhead)
    canvas.drawRect(
      Skia.XYWHRect(frame.width / 2 - 1, 0, 2, frame.height),
      frame.paints.playhead
    )
}
