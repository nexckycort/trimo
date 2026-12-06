import type { Crop, TransformValues } from '@trimo/core'

type Size = { width: number; height: number }

type Framing = { crop: Crop; flipX: boolean; flipY: boolean }

const MIN_SPAN = 0.01
const MIN_SCALE = 0.01
const COVER_EPSILON = 1e-4

export const FRAMING_FLOATS = 24

export const writeFraming = (
  out: Float32Array,
  canvas: Size,
  aspect: number,
  framing: Framing,
  transform: TransformValues
) => {
  const crop = framing.crop
  const spanX = Math.max(MIN_SPAN, 1 - crop.left - crop.right)
  const spanY = Math.max(MIN_SPAN, 1 - crop.top - crop.bottom)
  const fit =
    Math.min(canvas.width / (aspect * spanX), canvas.height / spanY) *
    Math.max(transform.scale, MIN_SCALE)
  const radians = (transform.rotation * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const unitX = aspect * fit * (framing.flipX ? -1 : 1)
  const unitY = fit * (framing.flipY ? -1 : 1)
  const centerX = crop.left + spanX / 2
  const centerY = crop.top + spanY / 2
  const a = (cos * canvas.width) / unitX
  const b = (sin * canvas.height) / unitX
  const d = (-sin * canvas.width) / unitY
  const e = (cos * canvas.height) / unitY
  out[0] = a
  out[1] = b
  out[2] = centerX - a * transform.x - b * transform.y
  out[4] = d
  out[5] = e
  out[6] = centerY - d * transform.x - e * transform.y
  out[8] = crop.left
  out[9] = crop.top
  out[10] = crop.left + spanX
  out[11] = crop.top + spanY
  out[12] = 1 / (aspect * fit)
  out[13] = 1 / fit
  out[14] = Math.min(1, Math.max(0, transform.opacity))
  const canvasAspect = canvas.width / canvas.height
  out[20] = aspect > canvasAspect ? canvasAspect / aspect : 1
  out[21] = aspect > canvasAspect ? 1 : aspect / canvasAspect
  out[22] = 0.5 - 0.5 * out[20]
  out[23] = 0.5 - 0.5 * out[21]
  return (
    transform.opacity >= 1 &&
    corner(out, 0, 0) &&
    corner(out, 1, 0) &&
    corner(out, 0, 1) &&
    corner(out, 1, 1)
  )
}

const corner = (out: Float32Array, u: number, v: number) => {
  const x = out[0]! * u + out[1]! * v + out[2]!
  const y = out[4]! * u + out[5]! * v + out[6]!
  return (
    x >= out[8]! - COVER_EPSILON &&
    x <= out[10]! + COVER_EPSILON &&
    y >= out[9]! - COVER_EPSILON &&
    y <= out[11]! + COVER_EPSILON
  )
}

export const OVERLAY_FLOATS = 16

export const writeOverlay = (
  out: Float32Array,
  canvas: Size,
  aspect: number,
  transform: TransformValues
) => {
  const width = transform.scale * canvas.width
  const height = width / aspect
  const radians = (transform.rotation * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const ax = (cos * width) / canvas.width
  const bx = (-sin * height) / canvas.width
  const ay = (sin * width) / canvas.height
  const by = (cos * height) / canvas.height
  out[0] = ax
  out[1] = bx
  out[2] = transform.x - 0.5 * (ax + bx)
  out[3] = width > 0 ? 1 / width : 0
  out[4] = ay
  out[5] = by
  out[6] = transform.y - 0.5 * (ay + by)
  out[7] = height > 0 ? 1 / height : 0
  out[8] = width
  out[9] = height
  out[10] = Math.min(1, Math.max(0, transform.opacity))
}
