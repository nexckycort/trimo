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

export type SnapGuides = {
  centerX: boolean
  centerY: boolean
  left: boolean
  right: boolean
  top: boolean
  bottom: boolean
}

export const NO_SNAP: SnapGuides = {
  centerX: false,
  centerY: false,
  left: false,
  right: false,
  top: false,
  bottom: false,
}

const SNAP_PX = 8
const SQUARE_SNAP_DEGREES = 4

const snapAxis = (center: number, half: number, length: number) => {
  'worklet'
  const near = (from: number, to: number) =>
    Math.abs(from - to) * length < SNAP_PX
  if (near(center, 0.5)) return { value: 0.5, line: 'center' }
  if (near(center - half, 0)) return { value: clamp(half, 0, 1), line: 'start' }
  if (near(center + half, 1))
    return { value: clamp(1 - half, 0, 1), line: 'end' }
  return { value: center, line: null }
}

export const snappedCenter = (
  placement: Placement,
  base: Size,
  size: Size
): Point & { guides: SnapGuides } => {
  'worklet'
  const radians = (placement.rotation * Math.PI) / 180
  const cos = Math.abs(Math.cos(radians))
  const sin = Math.abs(Math.sin(radians))
  const halfX =
    (placement.scale * (base.width * cos + base.height * sin)) / 2 / size.width
  const halfY =
    (placement.scale * (base.width * sin + base.height * cos)) / 2 / size.height
  const x = snapAxis(placement.x, halfX, size.width)
  const y = snapAxis(placement.y, halfY, size.height)
  return {
    x: x.value,
    y: y.value,
    guides: {
      centerX: x.line === 'center',
      centerY: y.line === 'center',
      left: x.line === 'start',
      right: x.line === 'end',
      top: y.line === 'start',
      bottom: y.line === 'end',
    },
  }
}

export const sameGuides = (a: SnapGuides, b: SnapGuides) => {
  'worklet'
  return (
    a.centerX === b.centerX &&
    a.centerY === b.centerY &&
    a.left === b.left &&
    a.right === b.right &&
    a.top === b.top &&
    a.bottom === b.bottom
  )
}

export const newGuide = (next: SnapGuides, previous: SnapGuides) => {
  'worklet'
  return (
    (next.centerX && !previous.centerX) ||
    (next.centerY && !previous.centerY) ||
    (next.left && !previous.left) ||
    (next.right && !previous.right) ||
    (next.top && !previous.top) ||
    (next.bottom && !previous.bottom)
  )
}

export const normalizedDegrees = (degrees: number) => {
  'worklet'
  const wrapped = ((((degrees + 180) % 360) + 360) % 360) - 180
  return wrapped === -180 ? 180 : wrapped
}

export const squaredAngle = (degrees: number) => {
  'worklet'
  const nearest = Math.round(degrees / 90) * 90
  if (Math.abs(degrees - nearest) > SQUARE_SNAP_DEGREES) return null
  return normalizedDegrees(nearest)
}

export const formatDegrees = (degrees: number) => {
  'worklet'
  const rounded = Math.round(normalizedDegrees(degrees))
  return `${rounded === 0 || rounded === -180 ? Math.abs(rounded) : rounded}°`
}

export const formatOffset = (value: number) => {
  'worklet'
  const percent = Math.round((value - 0.5) * 100)
  return percent > 0 ? `+${percent}` : `${percent}`
}
