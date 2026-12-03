import type { SkCanvas, SkPaint } from '@shopify/react-native-skia'
import { usToPx } from '../timeline/geometry'

export const drawFades = (
  canvas: SkCanvas,
  item: { left: number; right: number; top: number; height: number },
  fades: { fadeInUs: number; fadeOutUs: number },
  pxPerSecond: number,
  paint: SkPaint
) => {
  'worklet'
  const width = item.right - item.left
  const bottom = item.top + item.height
  const inPx = Math.min(usToPx(fades.fadeInUs, pxPerSecond), width)
  const outPx = Math.min(usToPx(fades.fadeOutUs, pxPerSecond), width - inPx)
  if (inPx > 0)
    canvas.drawLine(item.left, bottom, item.left + inPx, item.top, paint)
  if (outPx > 0)
    canvas.drawLine(item.right - outPx, item.top, item.right, bottom, paint)
}
