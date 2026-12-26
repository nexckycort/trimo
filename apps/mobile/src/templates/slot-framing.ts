import type { Crop } from '@trimo/core'

export type Spans = { x: number; y: number }

const MOST_ZOOM = 3
const SMALLEST_SPAN = 0.11
const EPSILON = 1e-4

export const widestSpans = (crop: Crop): Spans => {
  const x = 1 - crop.left - crop.right
  const y = 1 - crop.top - crop.bottom
  const widest = Math.max(x, y)
  return { x: x / widest, y: y / widest }
}

export const maxZoomOf = (widest: Spans) =>
  Math.max(1, Math.min(MOST_ZOOM, Math.min(widest.x, widest.y) / SMALLEST_SPAN))

export const zoomOf = (crop: Crop, widest: Spans) => {
  'worklet'
  return widest.x / (1 - crop.left - crop.right)
}

export const centeredCrop = (widest: Spans): Crop => ({
  left: (1 - widest.x) / 2,
  right: (1 - widest.x) / 2,
  top: (1 - widest.y) / 2,
  bottom: (1 - widest.y) / 2,
})

const within = (start: number, spare: number) => {
  'worklet'
  return Math.min(Math.max(start, 0), Math.max(spare, 0))
}

export const pannedCrop = (crop: Crop, moveX: number, moveY: number): Crop => {
  'worklet'
  const spareX = crop.left + crop.right
  const spareY = crop.top + crop.bottom
  const left = within(crop.left - moveX * (1 - spareX), spareX)
  const top = within(crop.top - moveY * (1 - spareY), spareY)
  return { left, right: spareX - left, top, bottom: spareY - top }
}

export const zoomedCrop = (
  crop: Crop,
  widest: Spans,
  zoom: number,
  focus: Spans
): Crop => {
  'worklet'
  if (Math.abs(zoomOf(crop, widest) - zoom) < EPSILON) return crop
  const spareX = 1 - widest.x / zoom
  const spareY = 1 - widest.y / zoom
  const heldX = crop.left + focus.x * (1 - crop.left - crop.right)
  const heldY = crop.top + focus.y * (1 - crop.top - crop.bottom)
  const left = within(heldX - (focus.x * widest.x) / zoom, spareX)
  const top = within(heldY - (focus.y * widest.y) / zoom, spareY)
  return { left, right: spareX - left, top, bottom: spareY - top }
}
