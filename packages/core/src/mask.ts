import {
  type Mask,
  type MaskShape,
  MAX_MASK_POSITION,
  MAX_MASK_SIZE,
  MIN_MASK_POSITION,
  MIN_MASK_SIZE,
} from './look-schema.ts'
import type { Crop } from './project.ts'
import { clamp } from './timeline.ts'

export const DEFAULT_MASK: Mask = {
  shape: 'circle',
  feather: 0.1,
  invert: false,
}

export const MASK_PLACEMENT = {
  x: 0.5,
  y: 0.5,
  width: 1,
  height: 1,
  rotation: 0,
}
export type MaskPlacement = typeof MASK_PLACEMENT

export const maskPlacement = (mask: Mask): MaskPlacement => ({
  x: mask.x ?? MASK_PLACEMENT.x,
  y: mask.y ?? MASK_PLACEMENT.y,
  width: mask.width ?? MASK_PLACEMENT.width,
  height: mask.height ?? MASK_PLACEMENT.height,
  rotation: mask.rotation ?? MASK_PLACEMENT.rotation,
})

export const normalizeMask = (mask: Mask): Mask => {
  const placed = maskPlacement(mask)
  const next = {
    x: position(placed.x),
    y: position(placed.y),
    width: size(placed.width),
    height: size(placed.height),
    rotation: wrapDegrees(placed.rotation),
  }
  return {
    shape: mask.shape,
    feather: clamp(mask.feather, 0, 1),
    invert: mask.invert,
    ...(next.x !== MASK_PLACEMENT.x && { x: next.x }),
    ...(next.y !== MASK_PLACEMENT.y && { y: next.y }),
    ...(next.width !== MASK_PLACEMENT.width && { width: next.width }),
    ...(next.height !== MASK_PLACEMENT.height && { height: next.height }),
    ...(next.rotation !== MASK_PLACEMENT.rotation && {
      rotation: next.rotation,
    }),
  }
}

const position = (value: number) =>
  clamp(value, MIN_MASK_POSITION, MAX_MASK_POSITION)

const size = (value: number) => clamp(value, MIN_MASK_SIZE, MAX_MASK_SIZE)

const LINE_FEATHER = 0.5

export const chooseMaskShape = (
  mask: Mask | null,
  shape: MaskShape | null
): Mask | null => {
  if (!shape) return null
  if (mask) return { ...mask, shape }
  return shape === 'linear' || shape === 'mirror'
    ? { ...DEFAULT_MASK, shape, feather: LINE_FEATHER }
    : { ...DEFAULT_MASK, shape }
}

export const flipMask = (mask: Mask, axis: 'x' | 'y'): Mask => {
  const placed = maskPlacement(mask)
  return normalizeMask(
    axis === 'x'
      ? { ...mask, x: 1 - placed.x, rotation: -placed.rotation }
      : { ...mask, y: 1 - placed.y, rotation: 180 - placed.rotation }
  )
}

export type EngineMask = {
  shape: MaskShape
  invert: boolean
  toMaskX: readonly [number, number, number]
  toMaskY: readonly [number, number, number]
  inner: number
  outer: number
  extentX: number
  extentY: number
}

type Size = { width: number; height: number }

type Framing = { crop: Crop; flipX: boolean; flipY: boolean }

const FEATHER_REACH = 0.25
const RECT_EXTENT = 0.4
const BAND_EXTENT = 0.25

export const engineMask = (
  mask: Mask,
  source: Size,
  framing?: Framing
): EngineMask => {
  const spanX = framing ? 1 - framing.crop.left - framing.crop.right : 1
  const spanY = framing ? 1 - framing.crop.top - framing.crop.bottom : 1
  const width = Math.max(source.width, 1) * spanX
  const height = Math.max(source.height, 1) * spanY
  const side = Math.min(width, height)
  const aspectX = width / side
  const aspectY = height / side
  const placed = maskPlacement(mask)
  const radians = (placed.rotation * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const line = mask.shape === 'linear' || mask.shape === 'mirror'
  const thinnest = Math.min(placed.width, placed.height)
  const unitX = line ? 1 : mask.shape === 'rect' ? thinnest : placed.width
  const unitY = line ? 1 : mask.shape === 'rect' ? thinnest : placed.height
  const [scaleX, shiftX] = toFrame(
    framing?.crop.left ?? 0,
    spanX,
    framing?.flipX
  )
  const [scaleY, shiftY] = toFrame(
    framing?.crop.top ?? 0,
    spanY,
    framing?.flipY
  )
  const row = (acrossX: number, acrossY: number) =>
    [
      acrossX * scaleX,
      acrossY * scaleY,
      acrossX * (shiftX - placed.x) + acrossY * (shiftY - placed.y),
    ] as const
  const extentY =
    mask.shape === 'mirror'
      ? BAND_EXTENT * placed.height
      : (RECT_EXTENT * aspectY * placed.height) / unitY
  const outer =
    mask.feather *
    FEATHER_REACH *
    (line ? Math.abs(sin) * aspectX + Math.abs(cos) * aspectY : 1)
  return {
    shape: mask.shape,
    invert: mask.invert,
    toMaskX: row((cos * aspectX) / unitX, (sin * aspectY) / unitX),
    toMaskY: row((sin * aspectX) / unitY, (-cos * aspectY) / unitY),
    inner: mask.shape === 'mirror' ? Math.min(outer, extentY) : outer,
    outer,
    extentX: (RECT_EXTENT * aspectX * placed.width) / unitX,
    extentY,
  }
}

const toFrame = (start: number, span: number, flipped = false) =>
  flipped
    ? ([-1 / span, 1 + start / span] as const)
    : ([1 / span, -start / span] as const)

const wrapDegrees = (degrees: number) => {
  const wrapped = ((((degrees + 180) % 360) + 360) % 360) - 180
  return wrapped === -180 && degrees > 0 ? 180 : wrapped
}
