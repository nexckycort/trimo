import {
  drawCover,
  drawFades,
  drawKeyframes,
  drawLabel,
  drawSelection,
  RADIUS,
} from './draw-shapes'
import type { Frame } from './frame'
import { contentShiftUs, drawnEndUs, drawnStartUs, drawnTop } from './gesture'
import { thumbnailStepUs } from './media-cache'
import type { LaneItem } from './scene'
import { usToX, xToUs } from './view'

const THUMB_INSET = 3
const WAVE_STEP_PX = 2
const WAVE_BAR_PX = 1

export const drawItems = (frame: Frame) => {
  const items = frame.scene.items
  for (let index = 0; index < items.length; index++)
    drawItem(frame, items[index]!)
}

const drawItem = (frame: Frame, item: LaneItem) => {
  const context = frame.context
  const clips = frame.scene.clips
  const startUs = drawnStartUs(
    frame.gesture,
    item.lane,
    item.index,
    item.startUs,
    clips
  )
  const endUs = drawnEndUs(
    frame.gesture,
    item.lane,
    item.index,
    item.endUs,
    clips
  )
  const left = usToX(startUs, frame.view)
  const right = usToX(endUs, frame.view)
  if (right < 0 || left > frame.width || right <= left) return
  const top = drawnTop(frame.gesture, item.lane, item.index, item.top)
  const height = item.height
  context.fillStyle = laneColor(frame, item)
  context.beginPath()
  context.roundRect(left, top, right - left, height, RADIUS)
  context.fill()
  const anchorUs =
    item.startUs + contentShiftUs(frame.gesture, item.lane, item.index)
  if (item.lane === 'audio')
    drawWaveform(frame, item, anchorUs, left, right, top)
  if (item.lane === 'overlay') drawOverlayThumbnail(frame, item, left, right)
  drawLabel(frame, item.label, left, right, top, height)
  drawFades(frame, left, right, top, height, item.fadeInUs, item.fadeOutUs)
  if (frame.agentTouched.has(item.id)) {
    context.strokeStyle = frame.palette.keyframe
    context.lineWidth = 3
    context.beginPath()
    context.roundRect(
      left + 1.5,
      top + 1.5,
      right - left - 3,
      height - 3,
      RADIUS
    )
    context.stroke()
  }
  const primary =
    frame.selectedLane === item.lane && frame.selectedIndex === item.index
  if (!primary && !frame.picked.has(`${item.lane}:${item.id}`)) return
  drawSelection(frame, left, right, top, height)
  if (primary)
    drawKeyframes(
      frame,
      anchorUs,
      item.keyframes,
      left,
      right,
      top + height / 2
    )
}

const laneColor = (frame: Frame, item: LaneItem) => {
  if (item.lane === 'audio') return frame.palette.audioLane
  if (item.lane === 'overlay') return frame.palette.overlayLane
  if (item.lane === 'filter') return frame.palette.filterLane
  return frame.palette.textLane
}

const drawOverlayThumbnail = (
  frame: Frame,
  item: LaneItem,
  left: number,
  right: number
) => {
  const side = item.height - THUMB_INSET * 2
  if (!item.assetId || right - left < side + THUMB_INSET * 2) return
  const bitmap = frame.media.thumbnail(
    item.assetId,
    item.inUs,
    thumbnailStepUs(0)
  )
  if (bitmap)
    drawCover(
      frame.context,
      bitmap,
      left + THUMB_INSET,
      item.top + THUMB_INSET,
      side,
      side
    )
}

const drawWaveform = (
  frame: Frame,
  item: LaneItem,
  anchorUs: number,
  left: number,
  right: number,
  top: number
) => {
  if (!item.assetId) return
  const waveform = frame.media.waveform(item.assetId)
  if (!waveform) return
  const context = frame.context
  const middle = top + item.height / 2
  const reach = item.height / 2 - 3
  const from = Math.max(left, 0)
  const to = Math.min(right, frame.width)
  context.fillStyle = frame.palette.laneAccent
  context.beginPath()
  for (let x = from; x < to; x += WAVE_STEP_PX) {
    const sourceUs = item.inUs + (xToUs(x, frame.view) - anchorUs) * item.speed
    const peak =
      waveform.peaks[
        Math.floor((sourceUs * waveform.peaksPerSecond) / 1_000_000)
      ] ?? 0
    const half = Math.max(0.5, peak * reach)
    context.rect(x, middle - half, WAVE_BAR_PX, half * 2)
  }
  context.fill()
}
