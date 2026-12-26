import type { Crop } from '@trimo/core'
import type { SnapGuides } from '@/editor/transform-geometry'

const SNAP_PX = 4
const EPSILON = 1e-4

export type HeldFrame = {
  clipId: string
  startUs: number
  crop: Crop
  flipX: boolean
  flipY: boolean
  width: number
  height: number
}

const slide = (start: number, end: number, move: number, length: number) => {
  'worklet'
  const spare = start + end
  if (spare < EPSILON) return { start, end }
  const perPx = (1 - spare) / length
  const moved = start - move * perPx
  const center = spare / 2
  const next =
    Math.abs(moved - center) < SNAP_PX * perPx
      ? center
      : Math.min(Math.max(moved, 0), spare)
  return { start: next, end: spare - next }
}

export const reframed = (held: HeldFrame, moveX: number, moveY: number) => {
  'worklet'
  const { crop } = held
  const x = slide(
    crop.left,
    crop.right,
    held.flipX ? -moveX : moveX,
    held.width
  )
  const y = slide(
    crop.top,
    crop.bottom,
    held.flipY ? -moveY : moveY,
    held.height
  )
  return { left: x.start, right: x.end, top: y.start, bottom: y.end }
}

export const sameCrop = (a: Crop, b: Crop) => {
  'worklet'
  return (
    a.left === b.left &&
    a.right === b.right &&
    a.top === b.top &&
    a.bottom === b.bottom
  )
}

export const shownCrop = (crop: Crop, flipX: boolean, flipY: boolean) => {
  'worklet'
  return {
    left: flipX ? crop.right : crop.left,
    right: flipX ? crop.left : crop.right,
    top: flipY ? crop.bottom : crop.top,
    bottom: flipY ? crop.top : crop.bottom,
  }
}

export const reframeGuides = (shown: Crop): SnapGuides => {
  'worklet'
  const movesX = shown.left + shown.right >= EPSILON
  const movesY = shown.top + shown.bottom >= EPSILON
  return {
    centerX: movesX && Math.abs(shown.left - shown.right) < EPSILON,
    centerY: movesY && Math.abs(shown.top - shown.bottom) < EPSILON,
    left: movesX && shown.left < EPSILON,
    right: movesX && shown.right < EPSILON,
    top: movesY && shown.top < EPSILON,
    bottom: movesY && shown.bottom < EPSILON,
  }
}

export const frameBar = (before: number, after: number, length: number) => {
  'worklet'
  const spare = before + after
  return {
    visible: spare >= EPSILON,
    offset: before * length,
    size: (1 - spare) * length,
  }
}
