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

const turned = (x: number, y: number, degrees: number): Point => {
  'worklet'
  const radians = (degrees * Math.PI) / 180
  return {
    x: x * Math.cos(radians) - y * Math.sin(radians),
    y: x * Math.sin(radians) + y * Math.cos(radians),
  }
}

export type CornerBox = {
  center: Point
  halfWidth: number
  halfHeight: number
  rotation: number
}

export type Stage = { frame: Size; inset: Point }

export const reachableCorner = (
  box: CornerBox,
  signX: number,
  signY: number,
  stage: Stage
): Point => {
  'worklet'
  const corner = turned(
    signX * box.halfWidth,
    signY * box.halfHeight,
    box.rotation
  )
  const margin = CORNER / 2
  return {
    x:
      clamp(
        box.center.x + corner.x,
        margin - stage.inset.x,
        stage.frame.width + stage.inset.x - margin
      ) - box.center.x,
    y:
      clamp(
        box.center.y + corner.y,
        margin - stage.inset.y,
        stage.frame.height + stage.inset.y - margin
      ) - box.center.y,
  }
}

export const cornerNudge = (
  box: CornerBox,
  signX: number,
  signY: number,
  stage: Stage,
  boxScale: number
): Point => {
  'worklet'
  const corner = turned(
    signX * box.halfWidth,
    signY * box.halfHeight,
    box.rotation
  )
  const reach = reachableCorner(box, signX, signY, stage)
  const local = turned(reach.x - corner.x, reach.y - corner.y, -box.rotation)
  const scale = Math.max(0.01, boxScale)
  return { x: local.x / scale, y: local.y / scale }
}

export const grabsCorner = (offset: Point, box: CornerBox, stage: Stage) => {
  'worklet'
  const corner = reachableCorner(box, 1, 1, stage)
  const toCorner = Math.hypot(offset.x - corner.x, offset.y - corner.y)
  return toCorner < CORNER_REACH && toCorner < Math.hypot(offset.x, offset.y)
}

export const cornerBox = (
  placement: Placement,
  base: Size,
  frame: Size
): CornerBox => {
  'worklet'
  return {
    center: { x: placement.x * frame.width, y: placement.y * frame.height },
    halfWidth: (placement.scale * base.width) / 2,
    halfHeight: (placement.scale * base.height) / 2,
    rotation: placement.rotation,
  }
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
