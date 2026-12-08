import type { Palette } from '@trimo/theme'
import { type Gesture, guideUs } from './gesture'
import { RULER_HEIGHT } from './metrics'
import { usToX, type View } from './view'

const PLAYHEAD_HEAD = 6
const GUIDE_DASH = [4, 3]
const NO_DASH: number[] = []

type OverlayFrame = {
  width: number
  height: number
  palette: Palette
  view: View
  hoverX: number
  gesture: Gesture
}

export type Overlay = ReturnType<typeof createOverlay>

export const createOverlay = (context: OffscreenCanvasRenderingContext2D) => ({
  context,
  hoverX: Number.NaN,
  guideX: Number.NaN,
  stale: true,
})

export const drawOverlay = (
  overlay: Overlay,
  frame: OverlayFrame,
  dpr: number
) => {
  const hoverX =
    frame.hoverX < 0 || frame.gesture.type !== 'none'
      ? Number.NaN
      : Math.round(frame.hoverX)
  const guide = guideUs(frame.gesture)
  const guideX =
    guide === null ? Number.NaN : Math.round(usToX(guide, frame.view))
  if (
    !overlay.stale &&
    Object.is(hoverX, overlay.hoverX) &&
    Object.is(guideX, overlay.guideX)
  )
    return false
  const context = overlay.context
  context.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (overlay.stale) context.clearRect(0, 0, frame.width, frame.height)
  else {
    clearColumn(context, overlay.hoverX, frame.height)
    clearColumn(context, overlay.guideX, frame.height)
  }
  overlay.stale = false
  overlay.hoverX = hoverX
  overlay.guideX = guideX
  if (!Number.isNaN(guideX)) drawGuide(context, frame, guideX)
  if (!Number.isNaN(hoverX)) {
    context.fillStyle = frame.palette.mutedForeground
    context.fillRect(hoverX, 0, 1, RULER_HEIGHT)
  }
  return true
}

const clearColumn = (
  context: OffscreenCanvasRenderingContext2D,
  x: number,
  height: number
) => {
  if (!Number.isNaN(x)) context.clearRect(x - 1, 0, 3, height)
}

const drawGuide = (
  context: OffscreenCanvasRenderingContext2D,
  frame: OverlayFrame,
  x: number
) => {
  context.strokeStyle = frame.palette.selection
  context.lineWidth = 1
  context.setLineDash(GUIDE_DASH)
  context.beginPath()
  context.moveTo(x + 0.5, RULER_HEIGHT)
  context.lineTo(x + 0.5, frame.height)
  context.stroke()
  context.setLineDash(NO_DASH)
}

export const visiblePlayheadX = (playheadUs: number, view: View) => {
  const x = Math.round(usToX(playheadUs, view))
  return x < -PLAYHEAD_HEAD || x > view.width + PLAYHEAD_HEAD ? null : x
}
