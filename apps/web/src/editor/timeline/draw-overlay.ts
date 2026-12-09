import type { Palette } from '@trimo/theme'
import { type Gesture, guideUs, type MarqueeBand, marqueeBand } from './gesture'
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
  scrollY: number
  hoverX: number
  gesture: Gesture
}

export type Overlay = ReturnType<typeof createOverlay>

export const createOverlay = (context: OffscreenCanvasRenderingContext2D) => ({
  context,
  hoverX: Number.NaN,
  guideX: Number.NaN,
  marquee: null as MarqueeBand | null,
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
  const marquee = marqueeBand(frame.gesture, frame.view)
  if (
    !overlay.stale &&
    Object.is(hoverX, overlay.hoverX) &&
    Object.is(guideX, overlay.guideX) &&
    sameBand(marquee, overlay.marquee)
  )
    return false
  const context = overlay.context
  context.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (overlay.stale) context.clearRect(0, 0, frame.width, frame.height)
  else {
    clearColumn(context, overlay.hoverX, frame.height)
    clearColumn(context, overlay.guideX, frame.height)
    clearBand(context, overlay.marquee, frame.view, frame.scrollY, frame.height)
  }
  overlay.stale = false
  overlay.hoverX = hoverX
  overlay.guideX = guideX
  overlay.marquee = marquee
  if (marquee)
    drawBand(context, marquee, frame.view, frame.scrollY, frame.palette)
  if (!Number.isNaN(guideX)) drawGuide(context, frame, guideX)
  if (!Number.isNaN(hoverX)) {
    context.fillStyle = frame.palette.mutedForeground
    context.fillRect(hoverX, 0, 1, RULER_HEIGHT)
  }
  return true
}

const sameBand = (a: MarqueeBand | null, b: MarqueeBand | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.startUs === b.startUs &&
    a.endUs === b.endUs &&
    a.top === b.top &&
    a.bottom === b.bottom)

const clearBand = (
  context: OffscreenCanvasRenderingContext2D,
  band: MarqueeBand | null,
  view: View,
  scrollY: number,
  height: number
) => {
  if (!band) return
  const left = usToX(band.startUs, view)
  const right = usToX(band.endUs, view)
  context.clearRect(left - 3, 0, right - left + 6, height)
}

const drawBand = (
  context: OffscreenCanvasRenderingContext2D,
  band: MarqueeBand,
  view: View,
  scrollY: number,
  palette: Palette
) => {
  const left = usToX(band.startUs, view)
  const right = usToX(band.endUs, view)
  const top = band.top - scrollY
  context.fillStyle = palette.primarySubtle
  context.fillRect(left, top, right - left, band.bottom - band.top)
  context.strokeStyle = palette.primary
  context.lineWidth = 1
  context.strokeRect(
    left + 0.5,
    top + 0.5,
    right - left - 1,
    band.bottom - band.top - 1
  )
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
