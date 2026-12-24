import {
  type MaskPlacement,
  type MaskShape,
  MAX_MASK_POSITION,
  MAX_MASK_SIZE,
  MIN_MASK_POSITION,
  MIN_MASK_SIZE,
} from '@trimo/core'
import { clamp } from '../timeline/geometry'
import {
  normalizedDegrees,
  type Placement,
  squaredAngle,
  type Stage,
} from '../transform-geometry'
import { MASK_OUTLINES } from './mask-outlines'

type Size = { width: number; height: number }
type Point = { x: number; y: number }

export type LiveMask = MaskPlacement & { feather: number }

export type MaskGrab = 'move' | 'width' | 'height' | 'feather' | 'rotate'

export type MaskHandleName = Exclude<MaskGrab, 'move'>

export type MaskView = {
  x: number
  y: number
  radians: number
  unitX: number
  unitY: number
  halfWidth: number
  halfHeight: number
  itemRadians: number
  itemWidth: number
  itemHeight: number
}

export const HANDLE = 26
const HANDLE_REACH = HANDLE / 2 + 14
const HANDLE_GAP = 18
const OUTER_GAP = 48
const FEATHER_TRAVEL = 72
const LINE_HANDLE_SPAN = 0.3
const ROUND_EXTENT = 0.5
const RECT_EXTENT = 0.4
const BAND_EXTENT = 0.25

const HANDLES: readonly MaskHandleName[] = [
  'width',
  'height',
  'feather',
  'rotate',
]
const LINE_SIDES = [0]
const BAND_SIDES = [-1, 1]

const toRadians = (degrees: number) => {
  'worklet'
  return (degrees * Math.PI) / 180
}

const turn = (x: number, y: number, radians: number): Point => {
  'worklet'
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}

const position = (value: number) => {
  'worklet'
  return clamp(value, MIN_MASK_POSITION, MAX_MASK_POSITION)
}

const size = (value: number) => {
  'worklet'
  return clamp(value, MIN_MASK_SIZE, MAX_MASK_SIZE)
}

export const hasHandle = (shape: MaskShape, handle: MaskHandleName) => {
  'worklet'
  if (handle === 'width') return shape !== 'linear' && shape !== 'mirror'
  if (handle === 'height') return shape !== 'linear'
  return true
}

export const maskView = (
  mask: LiveMask,
  shape: MaskShape,
  item: Placement,
  base: Size,
  frame: Size
): MaskView => {
  'worklet'
  const itemWidth = Math.max(1, item.scale * base.width)
  const itemHeight = Math.max(1, item.scale * base.height)
  const side = Math.min(itemWidth, itemHeight)
  const itemRadians = toRadians(item.rotation)
  const offset = turn(
    (mask.x - 0.5) * itemWidth,
    (mask.y - 0.5) * itemHeight,
    itemRadians
  )
  const line = shape === 'linear' || shape === 'mirror'
  const unitX = line ? side : (shape === 'rect' ? itemWidth : side) * mask.width
  const unitY = (shape === 'rect' ? itemHeight : side) * mask.height
  const extent = shape === 'rect' ? RECT_EXTENT : ROUND_EXTENT
  const extentY = shape === 'mirror' ? BAND_EXTENT : extent
  return {
    x: item.x * frame.width + offset.x,
    y: item.y * frame.height + offset.y,
    radians: itemRadians + toRadians(mask.rotation),
    unitX,
    unitY,
    halfWidth: unitX * (line ? LINE_HANDLE_SPAN : extent),
    halfHeight: shape === 'linear' ? 0 : unitY * extentY,
    itemRadians,
    itemWidth,
    itemHeight,
  }
}

export const sameView = (a: MaskView, b: MaskView) => {
  'worklet'
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.radians === b.radians &&
    a.halfWidth === b.halfWidth &&
    a.halfHeight === b.halfHeight &&
    a.unitX === b.unitX &&
    a.unitY === b.unitY &&
    a.itemWidth === b.itemWidth &&
    a.itemHeight === b.itemHeight
  )
}

const localHandle = (
  view: MaskView,
  handle: MaskHandleName,
  feather: number
): Point => {
  'worklet'
  if (handle === 'width') return { x: view.halfWidth + HANDLE_GAP, y: 0 }
  if (handle === 'height') return { x: 0, y: -view.halfHeight - HANDLE_GAP }
  if (handle === 'rotate') return { x: -view.halfWidth - OUTER_GAP, y: 0 }
  return { x: 0, y: view.halfHeight + OUTER_GAP + feather * FEATHER_TRAVEL }
}

export const handlePoint = (
  view: MaskView,
  handle: MaskHandleName,
  feather: number,
  stage: Stage
): Point => {
  'worklet'
  const local = localHandle(view, handle, feather)
  const turned = turn(local.x, local.y, view.radians)
  const margin = HANDLE / 2
  return {
    x: clamp(
      view.x + turned.x,
      margin - stage.inset.x,
      stage.frame.width + stage.inset.x - margin
    ),
    y: clamp(
      view.y + turned.y,
      margin - stage.inset.y,
      stage.frame.height + stage.inset.y - margin
    ),
  }
}

export const maskGrabAt = (
  touch: Point,
  view: MaskView,
  shape: MaskShape,
  feather: number,
  stage: Stage
): MaskGrab => {
  'worklet'
  const toCenter = Math.hypot(touch.x - view.x, touch.y - view.y)
  return HANDLES.reduce<{ grab: MaskGrab; distance: number }>(
    (nearest, handle) => {
      if (!hasHandle(shape, handle)) return nearest
      const point = handlePoint(view, handle, feather, stage)
      const distance = Math.hypot(touch.x - point.x, touch.y - point.y)
      return distance < nearest.distance ? { grab: handle, distance } : nearest
    },
    { grab: 'move', distance: Math.min(HANDLE_REACH, toCenter) }
  ).grab
}

export const turnMask = (
  start: LiveMask,
  degrees: number
): Partial<LiveMask> => {
  'worklet'
  const rotation = normalizedDegrees(start.rotation + degrees)
  return { rotation: squaredAngle(rotation) ?? rotation }
}

export const pinchMask = (
  start: LiveMask,
  shape: MaskShape,
  scale: number
): Partial<LiveMask> => {
  'worklet'
  if (shape === 'linear') return {}
  if (shape === 'mirror') return { height: size(start.height * scale) }
  const factor = clamp(
    scale,
    MIN_MASK_SIZE / Math.min(start.width, start.height),
    MAX_MASK_SIZE / Math.max(start.width, start.height)
  )
  return { width: start.width * factor, height: start.height * factor }
}

export const dragMask = (
  start: LiveMask,
  view: MaskView,
  grab: MaskGrab,
  touch: Point,
  translation: Point
): Partial<LiveMask> => {
  'worklet'
  if (grab === 'move') {
    const moved = turn(translation.x, translation.y, -view.itemRadians)
    return {
      x: position(start.x + moved.x / view.itemWidth),
      y: position(start.y + moved.y / view.itemHeight),
    }
  }
  if (grab === 'rotate') {
    const from = Math.atan2(touch.y - view.y, touch.x - view.x)
    const to = Math.atan2(
      touch.y + translation.y - view.y,
      touch.x + translation.x - view.x
    )
    return turnMask(start, ((to - from) * 180) / Math.PI)
  }
  const local = turn(translation.x, translation.y, -view.radians)
  if (grab === 'feather')
    return { feather: clamp(start.feather + local.y / FEATHER_TRAVEL, 0, 1) }
  if (grab === 'width')
    return { width: size(start.width * (1 + local.x / view.halfWidth)) }
  return { height: size(start.height * (1 - local.y / view.halfHeight)) }
}

type PathSink = {
  moveTo: (x: number, y: number) => unknown
  lineTo: (x: number, y: number) => unknown
  close: () => unknown
}

export const traceMask = (path: PathSink, shape: MaskShape, view: MaskView) => {
  'worklet'
  const cos = Math.cos(view.radians)
  const sin = Math.sin(view.radians)
  if (shape === 'linear' || shape === 'mirror') {
    const reach = view.itemWidth + view.itemHeight
    for (const side of shape === 'linear' ? LINE_SIDES : BAND_SIDES) {
      const x = view.x - side * view.halfHeight * sin
      const y = view.y + side * view.halfHeight * cos
      path.moveTo(x - reach * cos, y - reach * sin)
      path.lineTo(x + reach * cos, y + reach * sin)
    }
    return
  }
  const outline = MASK_OUTLINES[shape]
  for (let index = 0; index < outline.length; index += 2) {
    const x = outline[index]! * view.unitX
    const y = outline[index + 1]! * view.unitY
    const drawX = view.x + x * cos - y * sin
    const drawY = view.y + x * sin + y * cos
    if (index === 0) path.moveTo(drawX, drawY)
    if (index > 0) path.lineTo(drawX, drawY)
  }
  path.close()
}
