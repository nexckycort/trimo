import type { SkCanvas, SkPaint } from '@shopify/react-native-skia'
import { TRACK_TOP, usToPx } from '../timeline/geometry'

const MARKER_RADIUS = 2.5
const MARKER_INSET = 5

export const drawMarkers = (
  canvas: SkCanvas,
  markersUs: readonly number[],
  originX: number,
  width: number,
  pxPerSecond: number,
  paint: SkPaint
) => {
  'worklet'
  markersUs.forEach((markerUs) => {
    const x = originX + usToPx(markerUs, pxPerSecond)
    if (x < -MARKER_RADIUS || x > width + MARKER_RADIUS) return
    canvas.drawCircle(x, TRACK_TOP - MARKER_INSET, MARKER_RADIUS, paint)
  })
}
