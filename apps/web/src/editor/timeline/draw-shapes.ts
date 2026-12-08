import { KEYFRAME_SNAP_US } from '@trimo/core'
import type { Frame } from './frame'
import { HANDLE_WIDTH } from './metrics'
import { usToX } from './view'

export const RADIUS = 5
const GRIP_WIDTH = 2
const GRIP_HEIGHT = 14
const KEYFRAME_SIZE = 7
const LEFT_RADII = [RADIUS, 0, 0, RADIUS]
const RIGHT_RADII = [0, RADIUS, RADIUS, 0]

export const drawSelection = (
  frame: Frame,
  left: number,
  right: number,
  top: number,
  height: number
) => {
  const context = frame.context
  context.strokeStyle = frame.palette.selection
  context.lineWidth = 2
  context.beginPath()
  context.roundRect(left + 1, top + 1, right - left - 2, height - 2, RADIUS)
  context.stroke()
  context.fillStyle = frame.palette.selection
  context.beginPath()
  context.roundRect(left, top, HANDLE_WIDTH, height, LEFT_RADII)
  context.roundRect(
    right - HANDLE_WIDTH,
    top,
    HANDLE_WIDTH,
    height,
    RIGHT_RADII
  )
  context.fill()
  const gripHeight = Math.min(GRIP_HEIGHT, height / 2)
  const gripTop = top + (height - gripHeight) / 2
  context.fillStyle = frame.palette.background
  context.fillRect(
    left + (HANDLE_WIDTH - GRIP_WIDTH) / 2,
    gripTop,
    GRIP_WIDTH,
    gripHeight
  )
  context.fillRect(
    right - (HANDLE_WIDTH + GRIP_WIDTH) / 2,
    gripTop,
    GRIP_WIDTH,
    gripHeight
  )
}

export const keyframeLitChanged = (
  keyframesUs: readonly number[],
  fromUs: number,
  toUs: number
) =>
  keyframesUs.some(
    (timeUs) =>
      Math.abs(timeUs - fromUs) <= KEYFRAME_SNAP_US !==
      Math.abs(timeUs - toUs) <= KEYFRAME_SNAP_US
  )

export const drawKeyframes = (
  frame: Frame,
  anchorUs: number,
  keyframes: readonly { offsetUs: number }[],
  left: number,
  right: number,
  centerY: number
) => {
  const context = frame.context
  for (let index = 0; index < keyframes.length; index++) {
    const timeUs = anchorUs + keyframes[index]!.offsetUs
    const x = usToX(timeUs, frame.view)
    if (x < left || x > right) continue
    frame.keyframesUs.push(timeUs)
    context.fillStyle =
      Math.abs(timeUs - frame.playheadUs) <= KEYFRAME_SNAP_US
        ? frame.palette.keyframe
        : frame.palette.selection
    context.beginPath()
    context.moveTo(x, centerY - KEYFRAME_SIZE / 2)
    context.lineTo(x + KEYFRAME_SIZE / 2, centerY)
    context.lineTo(x, centerY + KEYFRAME_SIZE / 2)
    context.lineTo(x - KEYFRAME_SIZE / 2, centerY)
    context.closePath()
    context.fill()
  }
}

export const drawFades = (
  frame: Frame,
  left: number,
  right: number,
  top: number,
  height: number,
  fadeInUs: number,
  fadeOutUs: number
) => {
  if (fadeInUs <= 0 && fadeOutUs <= 0) return
  const context = frame.context
  const inPx = Math.min(
    (fadeInUs * frame.view.pxPerSecond) / 1_000_000,
    right - left
  )
  const outPx = Math.min(
    (fadeOutUs * frame.view.pxPerSecond) / 1_000_000,
    right - left
  )
  context.strokeStyle = frame.palette.laneLabel
  context.lineWidth = 1.5
  context.beginPath()
  if (inPx > 0) {
    context.moveTo(left, top + height)
    context.lineTo(left + inPx, top)
  }
  if (outPx > 0) {
    context.moveTo(right - outPx, top)
    context.lineTo(right, top + height)
  }
  context.stroke()
}

export const drawLabel = (
  frame: Frame,
  text: string,
  left: number,
  right: number,
  top: number,
  height: number
) => {
  if (text === '' || right - left < 16) return
  const context = frame.context
  context.save()
  context.beginPath()
  context.rect(left + 4, top, right - left - 8, height)
  context.clip()
  context.fillStyle = frame.palette.laneLabel
  context.font = '500 11px system-ui, sans-serif'
  context.textBaseline = 'middle'
  context.fillText(text, Math.max(left, 0) + 6, top + height / 2)
  context.restore()
}

export const drawCover = (
  context: OffscreenCanvasRenderingContext2D,
  bitmap: ImageBitmap,
  x: number,
  y: number,
  width: number,
  height: number
) => {
  const scale = Math.max(width / bitmap.width, height / bitmap.height)
  const sourceWidth = width / scale
  const sourceHeight = height / scale
  context.drawImage(
    bitmap,
    (bitmap.width - sourceWidth) / 2,
    (bitmap.height - sourceHeight) / 2,
    sourceWidth,
    sourceHeight,
    x,
    y,
    width,
    height
  )
}
