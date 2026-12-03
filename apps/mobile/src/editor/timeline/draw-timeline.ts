import {
  ClipOp,
  PaintStyle,
  Skia,
  type SkCanvas,
  type SkImage,
} from '@shopify/react-native-skia'
import type { PlacedClip } from '@trimo/core'
import { Colors } from '@/constants/theme'
import type { AssetThumbnails } from '../use-thumbnails'
import { TRACK_HEIGHT, usToPx } from './geometry'

export type TimelineFrame = {
  width: number
  height: number
  playheadUs: number
  pxPerSecond: number
  clips: PlacedClip[]
  thumbnails: Record<string, AssetThumbnails>
  selectedClipId: string | null
}

const CLIP_GAP = 2
const RADIUS = 6

export const drawTimeline = (canvas: SkCanvas, frame: TimelineFrame) => {
  'worklet'
  const originX = frame.width / 2 - usToPx(frame.playheadUs, frame.pxPerSecond)
  const top = (frame.height - TRACK_HEIGHT) / 2
  const fill = Skia.Paint()
  fill.setColor(Skia.Color(Colors.clip))
  const imagePaint = Skia.Paint()

  frame.clips.forEach((clip) => {
    const left = originX + usToPx(clip.startUs, frame.pxPerSecond)
    const right = originX + usToPx(clip.endUs, frame.pxPerSecond) - CLIP_GAP
    if (right < 0 || left > frame.width) return
    const rect = Skia.RRectXY(
      Skia.XYWHRect(left, top, right - left, TRACK_HEIGHT),
      RADIUS,
      RADIUS
    )
    canvas.save()
    canvas.clipRRect(rect, ClipOp.Intersect, true)
    canvas.drawRRect(rect, fill)
    const thumbs = frame.thumbnails[clip.assetId]
    if (thumbs && thumbs.images.length > 0) {
      const firstTile = Math.max(0, Math.floor(-left / TRACK_HEIGHT))
      const lastTile = Math.ceil((Math.min(right, frame.width) - left) / TRACK_HEIGHT)
      for (let tile = firstTile; tile < lastTile; tile++) {
        const x = left + tile * TRACK_HEIGHT
        const sourceUs =
          clip.inUs + (tile * TRACK_HEIGHT * 1_000_000) / frame.pxPerSecond
        const index = Math.min(
          Math.floor(sourceUs / thumbs.stepUs),
          thumbs.images.length - 1
        )
        drawCover(canvas, thumbs.images[index]!, x, top, imagePaint)
      }
    }
    canvas.restore()

    if (clip.id === frame.selectedClipId) {
      const border = Skia.Paint()
      border.setColor(Skia.Color(Colors.clipSelected))
      border.setStyle(PaintStyle.Stroke)
      border.setStrokeWidth(2)
      canvas.drawRRect(rect, border)
    }
  })

  const playhead = Skia.Paint()
  playhead.setColor(Skia.Color(Colors.playhead))
  canvas.drawRect(
    Skia.XYWHRect(frame.width / 2 - 1, 0, 2, frame.height),
    playhead
  )
}

const drawCover = (
  canvas: SkCanvas,
  image: SkImage,
  x: number,
  y: number,
  paint: ReturnType<typeof Skia.Paint>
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
