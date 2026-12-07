import { drawClips } from './draw-clips'
import { drawItems } from './draw-items'
import { drawRuler } from './draw-ruler'
import type { Frame } from './frame'
import { RULER_HEIGHT, TRACK_HEIGHT, TRACK_TOP } from './metrics'

export const drawTimeline = (frame: Frame, dpr: number) => {
  frame.keyframesUs.length = 0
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
}
