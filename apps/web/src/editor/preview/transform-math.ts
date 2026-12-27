import { TEXT_SAFE_AREA, type Transform } from '@trimo/core'
import { clamp } from '../timeline/view'

export type Placement = Pick<Transform, 'x' | 'y' | 'scale' | 'rotation'>

export type Size = { width: number; height: number }

export type Point = { x: number; y: number }

export type PlacedBox = { center: Point; size: Size; rotation: number }

export type Guides = { centerX: boolean; centerY: boolean }

export const NO_GUIDES: Guides = { centerX: false, centerY: false }

export const SNAP_PX = 8
export const CORNER_REACH_PX = 14
const SQUARE_SNAP_DEGREES = 4

export const placedBox = (
  placement: Placement,
  base: Size,
  frame: Size
): PlacedBox => ({
  center: { x: placement.x * frame.width, y: placement.y * frame.height },
  size: {
    width: base.width * placement.scale,
    height: base.height * placement.scale,
  },
  rotation: placement.rotation,
})

export const outsideSafeArea = (box: PlacedBox, frame: Size) => {
  const radians = (box.rotation * Math.PI) / 180
  const cos = Math.abs(Math.cos(radians))
  const sin = Math.abs(Math.sin(radians))
  const halfWidth = (box.size.width * cos + box.size.height * sin) / 2
  const halfHeight = (box.size.height * cos + box.size.width * sin) / 2
  return (
    box.center.x - halfWidth < TEXT_SAFE_AREA.left * frame.width ||
    box.center.x + halfWidth > (1 - TEXT_SAFE_AREA.right) * frame.width ||
    box.center.y - halfHeight < TEXT_SAFE_AREA.top * frame.height ||
    box.center.y + halfHeight > (1 - TEXT_SAFE_AREA.bottom) * frame.height
  )
}

export const cornerOf = (box: PlacedBox): Point => {
  const turned = rotate(
    { x: box.size.width / 2, y: box.size.height / 2 },
    box.rotation
  )
  return { x: box.center.x + turned.x, y: box.center.y + turned.y }
}

export const grabsCorner = (point: Point, box: PlacedBox) => {
  const corner = cornerOf(box)
  return Math.hypot(point.x - corner.x, point.y - corner.y) <= CORNER_REACH_PX
}

export const contains = (point: Point, box: PlacedBox) => {
  const local = rotate(
    { x: point.x - box.center.x, y: point.y - box.center.y },
    -box.rotation
  )
  return (
    Math.abs(local.x) <= box.size.width / 2 &&
    Math.abs(local.y) <= box.size.height / 2
  )
}

export const moved = (
  grabbed: Placement,
  delta: Point,
  frame: Size
): { placement: Placement; guides: Guides } => {
  if (frame.width === 0 || frame.height === 0)
    return { placement: grabbed, guides: NO_GUIDES }
  const x = clamp(grabbed.x + delta.x / frame.width, 0, 1)
  const y = clamp(grabbed.y + delta.y / frame.height, 0, 1)
  const centerX = Math.abs(x - 0.5) * frame.width < SNAP_PX
  const centerY = Math.abs(y - 0.5) * frame.height < SNAP_PX
  return {
    placement: { ...grabbed, x: centerX ? 0.5 : x, y: centerY ? 0.5 : y },
    guides: { centerX, centerY },
  }
}

export const cornerDragged = (
  grabbed: Placement,
  grab: Point,
  delta: Point,
  limits: { minScale: number; maxScale: number }
): Placement => {
  const x = grab.x + delta.x
  const y = grab.y + delta.y
  const rotation =
    grabbed.rotation +
    ((Math.atan2(y, x) - Math.atan2(grab.y, grab.x)) * 180) / Math.PI
  return {
    ...grabbed,
    scale: clamp(
      (grabbed.scale * Math.hypot(x, y)) /
        Math.max(1, Math.hypot(grab.x, grab.y)),
      limits.minScale,
      limits.maxScale
    ),
    rotation: squaredAngle(wrapDegrees(rotation)) ?? wrapDegrees(rotation),
  }
}

export const squaredAngle = (degrees: number) => {
  const nearest = Math.round(degrees / 90) * 90
  if (Math.abs(degrees - nearest) > SQUARE_SNAP_DEGREES) return null
  return nearest === -180 ? 180 : nearest
}

export const containedFrame = (canvas: Size, container: Size) => {
  if (canvas.width <= 0 || canvas.height <= 0)
    return { x: 0, y: 0, ...container }
  const scale = Math.min(
    container.width / canvas.width,
    container.height / canvas.height
  )
  const width = canvas.width * scale
  const height = canvas.height * scale
  return {
    x: (container.width - width) / 2,
    y: (container.height - height) / 2,
    width,
    height,
  }
}

export const wrapDegrees = (degrees: number) => {
  const wrapped = ((((degrees + 180) % 360) + 360) % 360) - 180
  return wrapped === -180 ? 180 : wrapped
}

const rotate = (point: Point, degrees: number): Point => {
  const radians = (degrees * Math.PI) / 180
  return {
    x: point.x * Math.cos(radians) - point.y * Math.sin(radians),
    y: point.x * Math.sin(radians) + point.y * Math.cos(radians),
  }
}
