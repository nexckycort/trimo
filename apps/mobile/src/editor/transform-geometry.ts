import type { Transform } from '@trimo/core'
import { clamp } from './timeline/geometry'

export type Placement = Pick<Transform, 'x' | 'y' | 'scale' | 'rotation'>

type Size = { width: number; height: number }
type Point = { x: number; y: number }

export const CORNER = 26
const CORNER_REACH = CORNER / 2 + 18

export const offsetFromCenter = (
  x: number,
  y: number,
  placement: Placement,
  size: Size
): Point => {
  'worklet'
  return {
    x: x - placement.x * size.width,
    y: y - placement.y * size.height,
  }
}

export const grabsCorner = (
  offset: Point,
  placement: Placement,
  base: Size
) => {
  'worklet'
  const halfWidth = (placement.scale * base.width) / 2
  const halfHeight = (placement.scale * base.height) / 2
  const radians = (placement.rotation * Math.PI) / 180
  const cornerX = halfWidth * Math.cos(radians) - halfHeight * Math.sin(radians)
  const cornerY = halfWidth * Math.sin(radians) + halfHeight * Math.cos(radians)
  const toCorner = Math.hypot(offset.x - cornerX, offset.y - cornerY)
  return toCorner < CORNER_REACH && toCorner < Math.hypot(offset.x, offset.y)
}

export const cornerDragged = (
  grabbed: Placement,
  grab: Point,
  translationX: number,
  translationY: number,
  minScale: number,
  maxScale: number
) => {
  'worklet'
  const x = grab.x + translationX
  const y = grab.y + translationY
  return {
    scale: clamp(
      (grabbed.scale * Math.hypot(x, y)) /
        Math.max(1, Math.hypot(grab.x, grab.y)),
      minScale,
      maxScale
    ),
    rotation:
      grabbed.rotation +
      ((Math.atan2(y, x) - Math.atan2(grab.y, grab.x)) * 180) / Math.PI,
  }
}

export const samePlacement = (a: Placement, b: Placement) => {
  'worklet'
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.scale === b.scale &&
    a.rotation === b.rotation
  )
}
