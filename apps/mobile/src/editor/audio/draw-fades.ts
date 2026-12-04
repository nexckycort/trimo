import type { SkCanvas, SkPaint } from '@shopify/react-native-skia'
import { usToPx } from '../timeline/geometry'

export const drawFades = (
  canvas: SkCanvas,
  left: number,
  right: number,
  top: number,
  height: number,
  fades: { fadeInUs: number; fadeOutUs: number },
  pxPerSecond: number,
  paint: SkPaint
) => {
  'worklet'
  const width = right - left
  const bottom = top + height
  const inPx = Math.min(usToPx(fades.fadeInUs, pxPerSecond), width)
  const outPx = Math.min(usToPx(fades.fadeOutUs, pxPerSecond), width - inPx)
  if (inPx > 0) canvas.drawLine(left, bottom, left + inPx, top, paint)
  if (outPx > 0) canvas.drawLine(right - outPx, top, right, bottom, paint)
}
