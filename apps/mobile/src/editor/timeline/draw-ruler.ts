import type { SkCanvas } from '@shopify/react-native-skia'
import { TRACK_TOP, usToPx } from './geometry'
import { MIN_LABEL_PX, rulerHasDots, rulerLabel, rulerStepUs } from './ruler'
import type { TimelinePaints } from './timeline-paints'

const LABEL_BASELINE = TRACK_TOP - 12
const DOT_RADIUS = 1.25

export const drawRuler = (
  canvas: SkCanvas,
  frame: {
    width: number
    pxPerSecond: number
    fps: number
    durationUs: number
    paints: TimelinePaints
  },
  originX: number
) => {
  'worklet'
  const stepUs = rulerStepUs(frame.pxPerSecond, frame.fps)
  const stepPx = usToPx(stepUs, frame.pxPerSecond)
  const dots = rulerHasDots(stepUs, frame.pxPerSecond)
  const first = Math.max(0, Math.floor((-MIN_LABEL_PX - originX) / stepPx))
  const last = Math.min(
    Math.ceil(frame.durationUs / stepUs),
    Math.ceil((frame.width + MIN_LABEL_PX - originX) / stepPx)
  )
  for (let index = first; index <= last; index++) {
    const x = originX + index * stepPx
    const label = rulerLabel(index, stepUs, frame.fps)
    canvas.drawText(
      label,
      x - frame.paints.rulerFont.measureText(label).width / 2,
      LABEL_BASELINE,
      frame.paints.ruler,
      frame.paints.rulerFont
    )
    if (dots)
      canvas.drawCircle(
        x + stepPx / 2,
        LABEL_BASELINE - 4,
        DOT_RADIUS,
        frame.paints.ruler
      )
  }
}
