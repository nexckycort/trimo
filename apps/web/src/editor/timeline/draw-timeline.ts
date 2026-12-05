import { drawClips } from './draw-clips'
import { drawItems } from './draw-items'
import { drawRuler } from './draw-ruler'
import type { Frame } from './frame'
import { guideUs } from './gesture'
import { RULER_HEIGHT, TRACK_HEIGHT, TRACK_TOP } from './metrics'
import { usToX } from './view'

const PLAYHEAD_HEAD = 6
const GUIDE_DASH = [4, 3]
const NO_DASH: number[] = []

export const drawTimeline = (frame: Frame, dpr: number) => {
  const context = frame.context
  context.setTransform(dpr, 0, 0, dpr, 0, 0)
  context.fillStyle = frame.palette.card
  context.fillRect(0, 0, frame.width, frame.height)
  context.save()
  context.beginPath()
  context.rect(0, RULER_HEIGHT, frame.width, frame.height - RULER_HEIGHT)
  context.clip()
  context.translate(0, -frame.scrollY)
  context.fillStyle = frame.palette.background
  context.fillRect(0, TRACK_TOP, frame.width, TRACK_HEIGHT)
  drawClips(frame)
  drawItems(frame)
  context.restore()
  drawRuler(frame)
  drawGuide(frame)
  drawHover(frame)
  drawPlayhead(frame)
}

const drawGuide = (frame: Frame) => {
  const timeUs = guideUs(frame.gesture)
  if (timeUs === null) return
  const context = frame.context
  const x = Math.round(usToX(timeUs, frame.view)) + 0.5
  context.strokeStyle = frame.palette.selection
  context.lineWidth = 1
  context.setLineDash(GUIDE_DASH)
  context.beginPath()
  context.moveTo(x, RULER_HEIGHT)
  context.lineTo(x, frame.height)
  context.stroke()
  context.setLineDash(NO_DASH)
}

const drawHover = (frame: Frame) => {
  if (frame.hoverX < 0 || frame.gesture.type !== 'none') return
  frame.context.fillStyle = frame.palette.mutedForeground
  frame.context.fillRect(Math.round(frame.hoverX), 0, 1, RULER_HEIGHT)
}

const drawPlayhead = (frame: Frame) => {
  const context = frame.context
  const x = Math.round(usToX(frame.playheadUs, frame.view))
  if (x < -PLAYHEAD_HEAD || x > frame.width + PLAYHEAD_HEAD) return
  context.fillStyle = frame.palette.playhead
  context.fillRect(x - 1, 0, 2, frame.height)
  context.beginPath()
  context.moveTo(x - PLAYHEAD_HEAD, 0)
  context.lineTo(x + PLAYHEAD_HEAD, 0)
  context.lineTo(x + PLAYHEAD_HEAD, PLAYHEAD_HEAD)
  context.lineTo(x, PLAYHEAD_HEAD * 2)
  context.lineTo(x - PLAYHEAD_HEAD, PLAYHEAD_HEAD)
  context.closePath()
  context.fill()
}
