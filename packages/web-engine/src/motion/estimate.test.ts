import { describe, expect, test } from 'bun:test'
import { createMotionEstimator, type Motion } from './estimate.ts'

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
  const estimator = createMotionEstimator(WIDTH, HEIGHT)
  const first = estimator.next(frame(STILL, picture))
  expect(first).toEqual({ dx: 0, dy: 0, rotation: 0, scale: 1 })
  return estimator.next(frame(move, picture))
}

const within = (actual: number, expected: number, share = 0.05) =>
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(
    Math.abs(expected) * share + 5e-4
  )

const expectMotion = (motion: Motion, move: Move) => {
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

  test('a flat wall is the identity', () => {
    expect(measure({ ...STILL, tx: 5 }, () => 90)).toEqual({
      dx: 0,
      dy: 0,
      rotation: 0,
      scale: 1,
    })
  })

  test('a cut to an unrelated picture is the identity or ignored', () => {
    const estimator = createMotionEstimator(WIDTH, HEIGHT)
    estimator.next(frame(STILL))
    const motion = estimator.next(
      frame(STILL, (x, y) => 128 + 100 * Math.sin(x * 0.9) * Math.cos(y * 1.3))
    )
    expect(Number.isFinite(motion.dx)).toBe(true)
    expect(motion.scale).toBeGreaterThan(0)
  })

  test('consecutive frames measure each step, not the total', () => {
    const estimator = createMotionEstimator(WIDTH, HEIGHT)
    estimator.next(frame(STILL))
    estimator.next(frame({ ...STILL, tx: -3 }))
    expectMotion(estimator.next(frame({ ...STILL, tx: -6 })), {
      ...STILL,
      tx: -3,
    })
  })
})
