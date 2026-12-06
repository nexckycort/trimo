import { expect, test } from 'bun:test'
import { fillScale, NO_CROP } from '@trimo/core'
import {
  FRAMING_FLOATS,
  OVERLAY_FLOATS,
  writeFraming,
  writeOverlay,
} from './placement.ts'

const canvas = { width: 1080, height: 1920 }
const plain = { crop: NO_CROP, flipX: false, flipY: false }
const rest = { x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 }

const toSource = (out: Float32Array, u: number, v: number) => [
  out[0]! * u + out[1]! * v + out[2]!,
  out[4]! * u + out[5]! * v + out[6]!,
]

const framing = (
  aspect: number,
  transform: Partial<typeof rest>,
  options: Partial<typeof plain> = {}
) => {
  const out = new Float32Array(FRAMING_FLOATS)
  const covers = writeFraming(
    out,
    canvas,
    aspect,
    { ...plain, ...options },
    { ...rest, ...transform }
  )
  return { out, covers }
}

test('a landscape clip fits the portrait canvas width and letterboxes', () => {
  const { out, covers } = framing(16 / 9, {})
  const top = (1920 - 1080 / (16 / 9)) / 2 / 1920
  expect(toSource(out, 0.5, 0.5)).toEqual([0.5, 0.5])
  expect(toSource(out, 0, top)[0]).toBeCloseTo(0, 5)
  expect(toSource(out, 0, top)[1]).toBeCloseTo(0, 5)
  expect(toSource(out, 1, 1 - top)[0]).toBeCloseTo(1, 5)
  expect(toSource(out, 1, 1 - top)[1]).toBeCloseTo(1, 5)
  expect(covers).toBe(false)
})

test('the fill scale from core is the first scale that covers the canvas', () => {
  const size = { width: 1920, height: 1080 }
  ;[0, 30, 90, -45].forEach((rotation) => {
    const scale = fillScale(size, NO_CROP, canvas, rotation)
    expect(framing(16 / 9, { scale, rotation }).covers).toBe(true)
    expect(framing(16 / 9, { scale: scale * 0.98, rotation }).covers).toBe(
      false
    )
  })
})

test('a clockwise quarter turn shows the source top on the right', () => {
  const { out } = framing(1, { rotation: 90 })
  const right = toSource(out, 0.75, 0.5)
  expect(right[0]).toBeCloseTo(0.5, 5)
  expect(right[1]).toBeLessThan(0.5)
})

test('flips mirror around the clip center', () => {
  const flipped = framing(1, {}, { flipX: true, flipY: true }).out
  const point = toSource(flipped, 0.4, 0.45)
  const mirrored = toSource(framing(1, {}).out, 0.6, 0.55)
  expect(point[0]).toBeCloseTo(mirrored[0]!, 5)
  expect(point[1]).toBeCloseTo(mirrored[1]!, 5)
})

test('a crop keeps its center on the clip position and bounds the samples', () => {
  const crop = { left: 0.1, top: 0.2, right: 0.3, bottom: 0 }
  const { out } = framing(1, { x: 0.3, y: 0.7 }, { crop })
  const center = toSource(out, 0.3, 0.7)
  expect(center[0]).toBeCloseTo(0.4, 5)
  expect(center[1]).toBeCloseTo(0.6, 5)
  expect([...out.subarray(8, 12)].map((value) => +value.toFixed(5))).toEqual([
    0.1, 0.2, 0.7, 1,
  ])
})

test('a faded clip never covers the background and keeps its opacity', () => {
  const { out, covers } = framing(9 / 16, { opacity: 0.4 })
  expect(covers).toBe(false)
  expect(out[14]).toBeCloseTo(0.4, 5)
})

test('the blurred backdrop fills the canvas with the uncropped source', () => {
  const { out } = framing(16 / 9, {})
  expect(out[20]).toBeCloseTo(9 / 16 / (16 / 9), 5)
  expect(out[21]).toBe(1)
  expect(out[22]! + out[20]! / 2).toBeCloseTo(0.5, 5)
})

test('edges are one output pixel wide in source space', () => {
  const { out } = framing(16 / 9, {})
  expect(out[12]).toBeCloseTo(1 / 1080, 8)
  expect(out[13]).toBeCloseTo(1 / 607.5, 8)
})

test('an overlay is as wide as its scale of the canvas, centered and turned clockwise', () => {
  const out = new Float32Array(OVERLAY_FLOATS)
  writeOverlay(out, canvas, 2, { ...rest, x: 0.25, y: 0.75, scale: 0.5 })
  const corner = (u: number, v: number) => [
    out[0]! * u + out[1]! * v + out[2]!,
    out[4]! * u + out[5]! * v + out[6]!,
  ]
  expect(corner(0, 0)[0]).toBeCloseTo(0, 5)
  expect(corner(1, 1)[0]).toBeCloseTo(0.5, 5)
  expect(corner(1, 1)[1]! - corner(0, 0)[1]!).toBeCloseTo(270 / 1920, 5)
  expect([out[8], out[9]]).toEqual([540, 270])
  writeOverlay(out, canvas, 1, { ...rest, rotation: 90, scale: 0.2 })
  expect(corner(1, 0)[0]).toBeCloseTo(0.6, 5)
  expect(corner(1, 0)[1]).toBeCloseTo(0.5 + 108 / 1920, 5)
})
