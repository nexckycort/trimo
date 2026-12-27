import { describe, expect, test } from 'bun:test'
import { MIN_MOTION_CONFIDENCE } from '@trimo/core'
import {
  createMotionEstimator,
  type Estimate,
  instantiateMotionModule,
  motionModuleUrl,
} from './estimate.ts'

const wasm = await instantiateMotionModule(
  await Bun.file(motionModuleUrl).arrayBuffer()
)

const WIDTH = 320
const HEIGHT = 180

const scene = (x: number, y: number) =>
  128 +
  40 * Math.sin(x * 0.11 + Math.sin(y * 0.05) * 2) +
  30 * Math.cos(y * 0.13 - x * 0.04) +
  25 * Math.sin((x + y) * 0.07) * Math.cos((x - 2 * y) * 0.031) +
  20 * Math.sin(Math.hypot(x - 90, y - 40) * 0.3)

type Move = { tx: number; ty: number; rotation: number; scale: number }

const STILL: Move = { tx: 0, ty: 0, rotation: 0, scale: 1 }

const frame = (
  move: Move,
  picture: (x: number, y: number) => number = scene
) => {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4)
  const cx = WIDTH / 2
  const cy = HEIGHT / 2
  const cos = Math.cos(-move.rotation)
  const sin = Math.sin(-move.rotation)
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++) {
      const px = x + 0.5 - cx - move.tx
      const py = y + 0.5 - cy - move.ty
      const value = picture(
        cx + (cos * px - sin * py) / move.scale,
        cy + (sin * px + cos * py) / move.scale
      )
      const at = 4 * (y * WIDTH + x)
      pixels[at] = value
      pixels[at + 1] = value
      pixels[at + 2] = value
      pixels[at + 3] = 255
    }
  return pixels
}

const measure = (move: Move, picture?: (x: number, y: number) => number) => {
  const estimator = createMotionEstimator(wasm, WIDTH, HEIGHT)
  const first = estimator.nextRgba(frame(STILL, picture))
  expect(first).toEqual({
    dx: 0,
    dy: 0,
    rotation: 0,
    scale: 1,
    confidence: 1,
    cut: false,
  })
  return estimator.nextRgba(frame(move, picture))
}

const within = (actual: number, expected: number, share = 0.05) =>
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(
    Math.abs(expected) * share + 5e-4
  )

const expectMotion = (motion: Estimate, move: Move) => {
  expect(motion.confidence).toBeGreaterThanOrEqual(MIN_MOTION_CONFIDENCE)
  expect(motion.cut).toBe(false)
  within(motion.dx, move.tx / WIDTH)
  within(motion.dy, move.ty / HEIGHT)
  within(motion.rotation, move.rotation)
  within(motion.scale - 1, move.scale - 1)
}

describe('createMotionEstimator', () => {
  test('a camera panning right moves the picture left', () => {
    const move = { ...STILL, tx: -6 }
    const motion = measure(move)
    expect(motion.dx).toBeLessThan(0)
    expectMotion(motion, move)
  })

  test('a camera tilting down moves the picture up', () => {
    const move = { ...STILL, ty: -4.5 }
    const motion = measure(move)
    expect(motion.dy).toBeLessThan(0)
    expectMotion(motion, move)
  })

  test('a fast shake across several pixels is measured', () => {
    const move = { ...STILL, tx: 17, ty: -11 }
    expectMotion(measure(move), move)
  })

  test('a step of a fraction of a pixel is measured to a twentieth of one', () => {
    const motion = measure({ ...STILL, tx: 2.3, ty: -1.6 })
    expect(Math.abs(motion.dx * WIDTH - 2.3)).toBeLessThan(0.05)
    expect(Math.abs(motion.dy * HEIGHT + 1.6)).toBeLessThan(0.05)
  })

  test('a clockwise roll is a positive rotation', () => {
    const move = { ...STILL, rotation: 0.03 }
    const motion = measure(move)
    expect(motion.rotation).toBeGreaterThan(0)
    expectMotion(motion, move)
  })

  test('zooming in grows the scale', () => {
    const move = { ...STILL, scale: 1.04 }
    const motion = measure(move)
    expect(motion.scale).toBeGreaterThan(1)
    expectMotion(motion, move)
  })

  test('a camera panning left and down while rolling left keeps every sign', () => {
    const move = { tx: 5, ty: -3, rotation: 0.02, scale: 1 }
    const motion = measure(move)
    expect(motion.dx).toBeGreaterThan(0)
    expect(motion.dy).toBeLessThan(0)
    expect(motion.rotation).toBeGreaterThan(0)
    expectMotion(motion, move)
  })

  test('pan, roll and zoom together', () => {
    const move = { tx: 3.5, ty: 2, rotation: -0.015, scale: 0.98 }
    expectMotion(measure(move), move)
  })

  test('a shake without a roll or zoom reports neither', () => {
    const motion = measure({ ...STILL, tx: 13, ty: -7 })
    expect(motion.rotation).toBe(0)
    expect(motion.scale).toBe(1)
  })

  test('a roll too fast for a hand is capped at the lowest trusted confidence', () => {
    const motion = measure({ ...STILL, rotation: 0.08 })
    expect(motion.rotation).toBeCloseTo(Math.asin(0.05), 6)
    expect(motion.confidence).toBe(MIN_MOTION_CONFIDENCE)
  })

  test('a flat wall is not a measurement', () => {
    expect(measure({ ...STILL, tx: 5 }, () => 90)).toEqual({
      dx: 0,
      dy: 0,
      rotation: 0,
      scale: 1,
      confidence: 0,
      cut: false,
    })
  })

  test('a cut to an unrelated picture is flagged and not measured', () => {
    const estimator = createMotionEstimator(wasm, WIDTH, HEIGHT)
    estimator.nextRgba(frame(STILL))
    estimator.nextRgba(frame({ ...STILL, tx: -4 }))
    expect(
      estimator.nextRgba(
        frame(
          STILL,
          (x, y) => 128 + 100 * Math.sin(x * 0.9) * Math.cos(y * 1.3)
        )
      )
    ).toEqual({
      dx: 0,
      dy: 0,
      rotation: 0,
      scale: 1,
      confidence: 0,
      cut: true,
    })
  })

  test('every point agreeing is full confidence', () => {
    expect(measure({ ...STILL, tx: 2 }).confidence).toBeGreaterThan(0.9)
  })

  test('a frame turning brighter and flatter is still tracked', () => {
    const estimator = createMotionEstimator(wasm, WIDTH, HEIGHT)
    estimator.nextRgba(frame(STILL))
    const move = { ...STILL, tx: 4, ty: -2 }
    expectMotion(
      estimator.nextRgba(frame(move, (x, y) => 0.7 * scene(x, y) + 60)),
      move
    )
  })

  test('a frame turning darker and harsher is still tracked', () => {
    const estimator = createMotionEstimator(wasm, WIDTH, HEIGHT)
    estimator.nextRgba(frame(STILL))
    const move = { ...STILL, tx: -3, rotation: 0.01 }
    expectMotion(
      estimator.nextRgba(frame(move, (x, y) => 1.3 * scene(x, y) - 50)),
      move
    )
  })

  test('a subject crossing the middle does not move the camera', () => {
    const estimator = createMotionEstimator(wasm, WIDTH, HEIGHT)
    const subject = (shift: number) => (x: number, y: number) =>
      Math.abs(x - WIDTH / 2) < 40 && Math.abs(y - HEIGHT / 2) < 30
        ? 128 + 90 * Math.sin((x - shift) * 0.4) * Math.cos(y * 0.35)
        : scene(x, y)
    estimator.nextRgba(frame(STILL, subject(0)))
    expectMotion(estimator.nextRgba(frame(STILL, subject(8))), STILL)
  })

  test('consecutive frames measure each step, not the total', () => {
    const estimator = createMotionEstimator(wasm, WIDTH, HEIGHT)
    estimator.nextRgba(frame(STILL))
    estimator.nextRgba(frame({ ...STILL, tx: -3 }))
    expectMotion(estimator.nextRgba(frame({ ...STILL, tx: -6 })), {
      ...STILL,
      tx: -3,
    })
  })
})

describe('nextPlane', () => {
  test('averages each block of the luma plane past its offset and padding', () => {
    const factor = 2
    const offset = 6
    const stride = WIDTH * factor + 10
    const plane = (pixels: Uint8ClampedArray) => {
      const bytes = new Uint8Array(offset + stride * HEIGHT * factor).fill(255)
      for (let y = 0; y < HEIGHT * factor; y++)
        for (let x = 0; x < WIDTH * factor; x++) {
          const pixel =
            pixels[
              4 * (Math.floor(y / factor) * WIDTH + Math.floor(x / factor))
            ]!
          const delta = Math.min(pixel, 255 - pixel)
          bytes[offset + y * stride + x] =
            pixel + ((x + y) % 2 ? delta : -delta)
        }
      return bytes
    }
    const fromPlane = createMotionEstimator(wasm, WIDTH, HEIGHT)
    const fromRgba = createMotionEstimator(wasm, WIDTH, HEIGHT)
    const move = { ...STILL, tx: 3, ty: -2 }
    const results = [frame(STILL), frame(move)].map((pixels) => {
      const bytes = plane(pixels)
      fromPlane.bytes(bytes.length).set(bytes)
      return [
        fromPlane.nextPlane(offset, stride, factor),
        fromRgba.nextRgba(pixels),
      ]
    })
    expect(results[1]![0]).toEqual(results[1]![1])
    expectMotion(results[1]![0]!, move)
  })
})
