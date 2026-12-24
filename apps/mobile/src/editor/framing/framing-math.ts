import {
  CLIP_FRAMING,
  type Crop,
  MIN_CROP_SPAN,
  type Project,
} from '@trimo/core'
import { clamp } from '../timeline/geometry'

type Size = { width: number; height: number }

type Rect = { x0: number; y0: number; x1: number; y1: number }

export type CropGrab =
  | 'move'
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'topLeft'
  | 'topRight'
  | 'bottomLeft'
  | 'bottomRight'

export type CropRatio = 'free' | '1:1' | '9:16' | '16:9'

export const CROP_RATIOS: readonly CropRatio[] = ['free', '1:1', '9:16', '16:9']

const RATIO_VALUES = { '1:1': 1, '9:16': 9 / 16, '16:9': 16 / 9 } as const

const toRect = (crop: Crop): Rect => {
  'worklet'
  return {
    x0: crop.left,
    y0: crop.top,
    x1: 1 - crop.right,
    y1: 1 - crop.bottom,
  }
}

const toCrop = (rect: Rect): Crop => {
  'worklet'
  return {
    left: rect.x0,
    top: rect.y0,
    right: 1 - rect.x1,
    bottom: 1 - rect.y1,
  }
}

const grabbedEdges = (grab: CropGrab) => {
  'worklet'
  return {
    left: grab === 'left' || grab === 'topLeft' || grab === 'bottomLeft',
    right: grab === 'right' || grab === 'topRight' || grab === 'bottomRight',
    top: grab === 'top' || grab === 'topLeft' || grab === 'topRight',
    bottom:
      grab === 'bottom' || grab === 'bottomLeft' || grab === 'bottomRight',
  }
}

const keepAspect = (
  start: Rect,
  free: Rect,
  edges: ReturnType<typeof grabbedEdges>,
  aspect: number
): Rect => {
  'worklet'
  const horizontal = edges.left || edges.right
  const vertical = edges.top || edges.bottom
  const freeWidth = free.x1 - free.x0
  const freeHeight = free.y1 - free.y0
  const grown =
    horizontal && (!vertical || freeWidth / freeHeight > aspect)
      ? { width: freeWidth, height: freeWidth / aspect }
      : { width: freeHeight * aspect, height: freeHeight }
  const anchorX = edges.left
    ? start.x1
    : edges.right
      ? start.x0
      : (start.x0 + start.x1) / 2
  const anchorY = edges.top
    ? start.y1
    : edges.bottom
      ? start.y0
      : (start.y0 + start.y1) / 2
  const roomX = edges.left
    ? anchorX
    : edges.right
      ? 1 - anchorX
      : 2 * Math.min(anchorX, 1 - anchorX)
  const roomY = edges.top
    ? anchorY
    : edges.bottom
      ? 1 - anchorY
      : 2 * Math.min(anchorY, 1 - anchorY)
  const fit = Math.min(1, roomX / grown.width, roomY / grown.height)
  const width = grown.width * fit
  const height = grown.height * fit
  const x0 = edges.left
    ? anchorX - width
    : edges.right
      ? anchorX
      : anchorX - width / 2
  const y0 = edges.top
    ? anchorY - height
    : edges.bottom
      ? anchorY
      : anchorY - height / 2
  return { x0, y0, x1: x0 + width, y1: y0 + height }
}

export const fitBox = (source: Size, crop: Crop, frame: Size): Size => {
  'worklet'
  const width = source.width * (1 - crop.left - crop.right)
  const height = source.height * (1 - crop.top - crop.bottom)
  if (width <= 0 || height <= 0) return frame
  const scale = Math.min(frame.width / width, frame.height / height)
  return { width: width * scale, height: height * scale }
}

export const cropAspect = (ratio: CropRatio, source: Size) => {
  'worklet'
  if (ratio === 'free' || source.width <= 0 || source.height <= 0) return null
  return (RATIO_VALUES[ratio] * source.height) / source.width
}

export const cropGrabAt = (
  x: number,
  y: number,
  crop: Crop,
  slop: number
): CropGrab => {
  'worklet'
  const rect = toRect(crop)
  const nearLeft = Math.abs(x - rect.x0) <= slop
  const nearRight = Math.abs(x - rect.x1) <= slop
  const nearTop = Math.abs(y - rect.y0) <= slop
  const nearBottom = Math.abs(y - rect.y1) <= slop
  const withinX = x >= rect.x0 - slop && x <= rect.x1 + slop
  const withinY = y >= rect.y0 - slop && y <= rect.y1 + slop
  if (nearTop && nearLeft) return 'topLeft'
  if (nearTop && nearRight) return 'topRight'
  if (nearBottom && nearLeft) return 'bottomLeft'
  if (nearBottom && nearRight) return 'bottomRight'
  if (nearLeft && withinY) return 'left'
  if (nearRight && withinY) return 'right'
  if (nearTop && withinX) return 'top'
  if (nearBottom && withinX) return 'bottom'
  return 'move'
}

export const dragCrop = (
  start: Crop,
  grab: CropGrab,
  dx: number,
  dy: number,
  aspect: number | null
): Crop => {
  'worklet'
  const rect = toRect(start)
  if (grab === 'move') {
    const moveX = clamp(dx, -rect.x0, 1 - rect.x1)
    const moveY = clamp(dy, -rect.y0, 1 - rect.y1)
    return toCrop({
      x0: rect.x0 + moveX,
      y0: rect.y0 + moveY,
      x1: rect.x1 + moveX,
      y1: rect.y1 + moveY,
    })
  }
  const edges = grabbedEdges(grab)
  const free = {
    x0: edges.left ? clamp(rect.x0 + dx, 0, rect.x1 - MIN_CROP_SPAN) : rect.x0,
    x1: edges.right ? clamp(rect.x1 + dx, rect.x0 + MIN_CROP_SPAN, 1) : rect.x1,
    y0: edges.top ? clamp(rect.y0 + dy, 0, rect.y1 - MIN_CROP_SPAN) : rect.y0,
    y1: edges.bottom
      ? clamp(rect.y1 + dy, rect.y0 + MIN_CROP_SPAN, 1)
      : rect.y1,
  }
  if (aspect === null) return toCrop(free)
  return toCrop(keepAspect(rect, free, edges, aspect))
}

export const lockCrop = (crop: Crop, aspect: number | null): Crop => {
  'worklet'
  if (aspect === null) return crop
  const rect = toRect(crop)
  const width = Math.min(rect.x1 - rect.x0, (rect.y1 - rect.y0) * aspect)
  const height = width / aspect
  const centerX = (rect.x0 + rect.x1) / 2
  const centerY = (rect.y0 + rect.y1) / 2
  return toCrop({
    x0: centerX - width / 2,
    y0: centerY - height / 2,
    x1: centerX + width / 2,
    y1: centerY + height / 2,
  })
}

export type CropEdge = 'left' | 'right' | 'top' | 'bottom'

export const CROP_EDGES: readonly CropEdge[] = [
  'left',
  'right',
  'top',
  'bottom',
]

const EDGE_SIGN = { left: 1, right: -1, top: 1, bottom: -1 } as const

export const setCropEdge = (
  crop: Crop,
  edge: CropEdge,
  value: number,
  aspect: number | null
): Crop => {
  const delta = (value - crop[edge]) * EDGE_SIGN[edge]
  const horizontal = edge === 'left' || edge === 'right'
  return dragCrop(
    crop,
    edge,
    horizontal ? delta : 0,
    horizontal ? 0 : delta,
    aspect
  )
}

export const showUncropped = (
  project: Project,
  clipId: string | null
): Project =>
  clipId === null
    ? project
    : {
        ...project,
        clips: project.clips.map((clip) => {
          if (clip.id !== clipId) return clip
          const { mask: _, ...unmasked } = clip
          return { ...unmasked, ...CLIP_FRAMING }
        }),
      }
