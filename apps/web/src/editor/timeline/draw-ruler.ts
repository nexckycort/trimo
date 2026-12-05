import type { Frame } from './frame'
import { RULER_HEIGHT } from './metrics'
import { rulerLabel, rulerTicks } from './ruler'
import { usToX, xToUs } from './view'

const MAJOR_TICK = 8
const MINOR_TICK = 4
const LABEL_X = 4
const LABEL_BASELINE = 13
const MARKER_SIZE = 5
const cached = {
  pxPerSecond: 0,
  fps: 0,
  ticks: { stepUs: 0, minorCount: 1 },
}

export const drawRuler = (frame: Frame) => {
  const context = frame.context
  const view = frame.view
  const palette = frame.palette
  context.fillStyle = palette.card
  context.fillRect(0, 0, frame.width, RULER_HEIGHT)
  const ticks = ticksFor(frame)
  const stepPx = (ticks.stepUs * view.pxPerSecond) / 1_000_000
  const first = Math.max(0, Math.floor(xToUs(-stepPx, view) / ticks.stepUs))
  const last = Math.ceil(xToUs(frame.width, view) / ticks.stepUs)
  context.fillStyle = palette.mutedForeground
  context.font = '500 10px system-ui, sans-serif'
  context.textBaseline = 'alphabetic'
  context.beginPath()
  for (let index = first; index <= last; index++) {
    const x = Math.round(usToX(index * ticks.stepUs, view)) + 0.5
    context.rect(x - 0.5, RULER_HEIGHT - MAJOR_TICK, 1, MAJOR_TICK)
    for (let minor = 1; minor < ticks.minorCount; minor++)
      context.rect(
        Math.round(x + (minor * stepPx) / ticks.minorCount) - 0.5,
        RULER_HEIGHT - MINOR_TICK,
        1,
        MINOR_TICK
      )
    context.fillText(
      label(frame, index, ticks.stepUs),
      x + LABEL_X,
      LABEL_BASELINE
    )
  }
  context.fill()
  context.fillStyle = palette.border
  context.fillRect(0, RULER_HEIGHT - 1, frame.width, 1)
  drawMarkers(frame)
}

const ticksFor = (frame: Frame) => {
  const fps = frame.scene.fps
  const pxPerSecond = frame.view.pxPerSecond
  if (cached.pxPerSecond === pxPerSecond && cached.fps === fps)
    return cached.ticks
  const ticks = rulerTicks(pxPerSecond, fps)
  if (ticks.stepUs !== cached.ticks.stepUs || fps !== cached.fps)
    frame.rulerLabels.clear()
  cached.pxPerSecond = pxPerSecond
  cached.fps = fps
  cached.ticks = ticks
  return ticks
}

const label = (frame: Frame, index: number, stepUs: number) => {
  const known = frame.rulerLabels.get(index)
  if (known !== undefined) return known
  const created = rulerLabel(index * stepUs, frame.scene.fps)
  frame.rulerLabels.set(index, created)
  return created
}

const drawMarkers = (frame: Frame) => {
  const context = frame.context
  const markers = frame.scene.markersUs
  if (markers.length === 0) return
  context.fillStyle = frame.palette.primary
  context.beginPath()
  for (let index = 0; index < markers.length; index++) {
    const x = usToX(markers[index]!, frame.view)
    if (x < -MARKER_SIZE || x > frame.width + MARKER_SIZE) continue
    context.moveTo(x - MARKER_SIZE, RULER_HEIGHT - MARKER_SIZE * 2)
    context.lineTo(x + MARKER_SIZE, RULER_HEIGHT - MARKER_SIZE * 2)
    context.lineTo(x, RULER_HEIGHT - 1)
    context.closePath()
  }
  context.fill()
}
