import { type PlacedClip, sourceTimeUs } from '@trimo/core'
import { CUT_BUTTON, cutCenterUs, showsCut } from './cut-geometry'
import {
  drawCover,
  drawFades,
  drawKeyframes,
  drawSelection,
  RADIUS,
} from './draw-shapes'
import type { Frame } from './frame'
import { drawnEndUs, drawnStartUs, liftedIndex } from './gesture'
import { thumbnailStepUs } from './media-cache'
import { CLIP_GAP, KEYFRAME_INSET, TRACK_HEIGHT, TRACK_TOP } from './metrics'
import { usToX } from './view'

const TILE_PX = Math.round((TRACK_HEIGHT * 16) / 9)
const LIFT_PX = 6
const FILTER_MARK_RADIUS = 3
const FILTER_MARK_INSET = 8
const CUT_GLYPH = 4
const CUT_RADIUS = 5

export const drawClips = (frame: Frame) => {
  const clips = frame.scene.clips
  const lifted = liftedIndex(frame.gesture)
  for (let index = 0; index < clips.length; index++)
    if (index !== lifted) drawClip(frame, index, 0)
  if (lifted < 0) {
    drawTransitions(frame)
    drawPickedClips(frame, 0)
    if (frame.selectedLane === 'clip' && clips[frame.selectedIndex])
      drawClipSelection(frame, frame.selectedIndex, 0)
    return
  }
  drawClip(frame, lifted, -LIFT_PX)
  drawPickedClips(frame, 0)
  drawClipSelection(frame, lifted, -LIFT_PX)
}

const drawPickedClips = (frame: Frame, liftPx: number) => {
  const clips = frame.scene.clips
  for (let index = 0; index < clips.length; index++) {
    const clip = clips[index]!
    if (!frame.picked.has(`clip:${clip.id}`)) continue
    if (index === frame.selectedIndex && frame.selectedLane === 'clip') continue
    const left = clipLeft(frame, index)
    const right = clipRight(frame, index)
    if (right < 0 || left > frame.width) continue
    drawSelection(frame, left, right, TRACK_TOP + liftPx, TRACK_HEIGHT)
  }
}

const clipLeft = (frame: Frame, index: number) =>
  usToX(
    drawnStartUs(
      frame.gesture,
      'clip',
      index,
      frame.scene.clips[index]!.startUs,
      frame.scene.clips
    ),
    frame.view
  )

const clipRight = (frame: Frame, index: number) =>
  usToX(
    drawnEndUs(
      frame.gesture,
      'clip',
      index,
      frame.scene.clips[index]!.endUs,
      frame.scene.clips
    ),
    frame.view
  ) - CLIP_GAP

const drawClip = (frame: Frame, index: number, liftPx: number) => {
  const context = frame.context
  const clip = frame.scene.clips[index]!
  const left = clipLeft(frame, index)
  const right = clipRight(frame, index)
  if (right < 0 || left > frame.width || right <= left) return
  const top = TRACK_TOP + liftPx
  context.save()
  context.beginPath()
  context.roundRect(left, top, right - left, TRACK_HEIGHT, RADIUS)
  context.clip()
  context.fillStyle = frame.palette.clip
  context.fillRect(left, top, right - left, TRACK_HEIGHT)
  drawThumbnails(frame, clip, left, right, top)
  if (clip.filter !== null) {
    context.fillStyle = frame.palette.primary
    context.beginPath()
    context.arc(
      left + FILTER_MARK_INSET,
      top + FILTER_MARK_INSET,
      FILTER_MARK_RADIUS,
      0,
      Math.PI * 2
    )
    context.fill()
  }
  drawFades(
    frame,
    left,
    right,
    top,
    TRACK_HEIGHT,
    clip.fadeInUs,
    clip.fadeOutUs
  )
  if (frame.agentTouched.has(clip.id)) {
    context.strokeStyle = frame.palette.keyframe
    context.lineWidth = 3
    context.beginPath()
    context.roundRect(
      left + 1.5,
      top + 1.5,
      right - left - 3,
      TRACK_HEIGHT - 3,
      RADIUS
    )
    context.stroke()
  }
  context.restore()
}

const drawThumbnails = (
  frame: Frame,
  clip: PlacedClip,
  left: number,
  right: number,
  top: number
) => {
  const view = frame.view
  const tileUs = (TILE_PX * 1_000_000) / view.pxPerSecond
  const originUs = clip.reversed
    ? clip.startUs
    : clip.startUs - clip.inUs / clip.speed
  const originX = usToX(originUs, view)
  const stepUs = thumbnailStepUs(tileUs * clip.speed)
  const firstTile = Math.floor((Math.max(left, 0) - originX) / TILE_PX)
  const lastTile = Math.ceil((Math.min(right, frame.width) - originX) / TILE_PX)
  for (let tile = firstTile; tile < lastTile; tile++) {
    const tileStartUs = Math.max(originUs + tile * tileUs, clip.startUs)
    const bitmap = frame.media.thumbnail(
      clip.assetId,
      sourceTimeUs(clip, Math.min(tileStartUs, clip.endUs - 1) - clip.startUs),
      stepUs
    )
    if (bitmap)
      drawCover(
        frame.context,
        bitmap,
        originX + tile * TILE_PX,
        top,
        TILE_PX,
        TRACK_HEIGHT
      )
  }
}

const drawTransitions = (frame: Frame) => {
  const context = frame.context
  const clips = frame.scene.clips
  const selectedClip = frame.selectedLane === 'clip' ? frame.selectedIndex : -1
  const selectedCut =
    frame.selectedLane === 'transition' ? frame.selectedIndex : -1
  const centerY = TRACK_TOP + TRACK_HEIGHT / 2
  for (let index = 0; index < clips.length - 1; index++) {
    const left = clipLeft(frame, index + 1)
    const right = clipRight(frame, index) + CLIP_GAP
    if (right < 0 || left > frame.width) continue
    if (right - left > CLIP_GAP) {
      context.fillStyle = frame.palette.primarySubtle
      context.fillRect(left, TRACK_TOP, right - left, TRACK_HEIGHT)
    }
    if (!showsCut(clips, index, selectedClip)) continue
    const centerX = usToX(cutCenterUs(clips, index), frame.view)
    context.fillStyle =
      clips[index]!.transitionUs > 0
        ? frame.palette.primary
        : frame.palette.muted
    context.beginPath()
    context.roundRect(
      centerX - CUT_BUTTON / 2,
      centerY - CUT_BUTTON / 2,
      CUT_BUTTON,
      CUT_BUTTON,
      CUT_RADIUS
    )
    context.fill()
    if (index === selectedCut) {
      context.strokeStyle = frame.palette.selection
      context.lineWidth = 2
      context.stroke()
    }
    context.fillStyle = frame.palette.foreground
    context.beginPath()
    context.moveTo(centerX - CUT_GLYPH, centerY - CUT_GLYPH)
    context.lineTo(centerX, centerY)
    context.lineTo(centerX - CUT_GLYPH, centerY + CUT_GLYPH)
    context.closePath()
    context.moveTo(centerX + CUT_GLYPH, centerY - CUT_GLYPH)
    context.lineTo(centerX, centerY)
    context.lineTo(centerX + CUT_GLYPH, centerY + CUT_GLYPH)
    context.closePath()
    context.fill()
  }
}

const drawClipSelection = (frame: Frame, index: number, liftPx: number) => {
  const left = clipLeft(frame, index)
  const right = clipRight(frame, index)
  if (right < 0 || left > frame.width) return
  const top = TRACK_TOP + liftPx
  drawSelection(frame, left, right, top, TRACK_HEIGHT)
  const clip = frame.scene.clips[index]!
  drawKeyframes(
    frame,
    clip.startUs,
    clip.keyframes,
    left,
    right,
    top + TRACK_HEIGHT - KEYFRAME_INSET
  )
}
