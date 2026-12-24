import { describe, expect, test } from 'bun:test'
import {
  createProject,
  DEFAULT_MASK,
  engineMask,
  insertClips,
  type Mask,
  MaskShape,
  setMask,
} from '@trimo/core'
import { showUncropped } from '../framing/framing-math'
import {
  dragMask,
  handlePoint,
  hasHandle,
  type LiveMask,
  maskGrabAt,
  maskView,
  pinchMask,
  traceMask,
  turnMask,
} from './mask-geometry'
import { liveMask, placeMask } from './placed-mask'

const frame = { width: 360, height: 640 }
const stage = { frame, inset: { x: 0, y: 0 } }
const base = { width: 360, height: 200 }
const still = { x: 0.5, y: 0.5, scale: 1, rotation: 0 }
const centered = liveMask(DEFAULT_MASK)
const touch = { x: 180, y: 320 }

const near = (value: number, expected: number) =>
  expect(value).toBeCloseTo(expected, 6)

describe('maskView', () => {
  test('sits where the engine puts the mask, through the transform of the clip', () => {
    const item = { x: 0.4, y: 0.6, scale: 1.5, rotation: 35 }
    const mask: Mask = {
      ...DEFAULT_MASK,
      x: 0.3,
      y: 0.7,
      width: 1.4,
      height: 0.6,
      rotation: 20,
    }
    const view = maskView(liveMask(mask), 'circle', item, base, frame)
    const engine = engineMask(mask, base)
    const toMask = (previewX: number, previewY: number) => {
      const dx = previewX - item.x * frame.width
      const dy = previewY - item.y * frame.height
      const angle = (-item.rotation * Math.PI) / 180
      const u =
        (dx * Math.cos(angle) - dy * Math.sin(angle)) /
          (item.scale * base.width) +
        0.5
      const v =
        (dx * Math.sin(angle) + dy * Math.cos(angle)) /
          (item.scale * base.height) +
        0.5
      const row = ([a, b, c]: readonly [number, number, number]) =>
        a * u + b * v + c
      return { x: row(engine.toMaskX), y: row(engine.toMaskY) }
    }

    const center = toMask(view.x, view.y)
    near(center.x, 0)
    near(center.y, 0)
    const points: { x: number; y: number }[] = []
    const keep = (x: number, y: number) => points.push({ x, y })
    traceMask({ moveTo: keep, lineTo: keep, close: () => {} }, 'circle', view)
    expect(points.length).toBeGreaterThan(20)
    for (const point of points) {
      const inMask = toMask(point.x, point.y)
      near(Math.hypot(inMask.x, inMask.y), 0.5)
    }
  })
})

describe('handles', () => {
  test('every handle can be grabbed where it is drawn', () => {
    const item = { ...still, rotation: 25 }
    for (const shape of MaskShape.literals) {
      const view = maskView(centered, shape, item, base, frame)
      for (const handle of ['width', 'height', 'feather', 'rotate'] as const) {
        const point = handlePoint(view, handle, centered.feather, stage)
        expect(maskGrabAt(point, view, shape, centered.feather, stage)).toBe(
          hasHandle(shape, handle) ? handle : 'move'
        )
      }
      expect(maskGrabAt(view, view, shape, centered.feather, stage)).toBe(
        'move'
      )
    }
  })

  test('a handle outside the stage waits at its edge', () => {
    const wide = { ...centered, width: 4, height: 4 }
    const view = maskView(wide, 'circle', still, base, frame)
    const point = handlePoint(view, 'width', 0, stage)
    expect(point.x).toBeLessThan(frame.width)
    expect(maskGrabAt(point, view, 'circle', 0, stage)).toBe('width')
  })
})

const drag = (
  grab: Parameters<typeof dragMask>[2],
  translation: { x: number; y: number },
  item = still,
  start: LiveMask = centered
) =>
  dragMask(
    start,
    maskView(start, 'circle', item, base, frame),
    grab,
    touch,
    translation
  )

describe('dragMask', () => {
  test('moving follows the finger inside a rotated and scaled clip', () => {
    const item = { ...still, scale: 2, rotation: 90 }
    const moved = drag('move', { x: 0, y: 72 }, item)
    near(moved.x!, 0.6)
    near(moved.y!, 0.5)
    const view = maskView(
      { ...centered, ...moved },
      'circle',
      item,
      base,
      frame
    )
    near(view.x, 180)
    near(view.y, 392)
  })

  test('the width and height handles keep under the finger', () => {
    near(drag('width', { x: 50, y: 30 }).width!, 1.5)
    near(drag('height', { x: 30, y: -50 }).height!, 1.5)
    expect(drag('width', { x: -900, y: 0 }).width).toBe(0.05)
  })

  test('the feather handle softens outwards and stops at its limits', () => {
    expect(drag('feather', { x: 0, y: 36 }).feather).toBeCloseTo(0.6, 6)
    expect(drag('feather', { x: 0, y: 900 }).feather).toBe(1)
    expect(drag('feather', { x: 0, y: -900 }).feather).toBe(0)
  })

  test('the rotation handle turns around the center of the mask', () => {
    const view = maskView(centered, 'circle', still, base, frame)
    const turned = dragMask(
      centered,
      view,
      'rotate',
      { x: 80, y: 320 },
      { x: 100 - 100 * Math.SQRT1_2, y: -100 * Math.SQRT1_2 }
    )
    near(turned.rotation!, 45)
  })
})

test('turning snaps to straight angles', () => {
  expect(turnMask(centered, 88).rotation).toBe(90)
  expect(turnMask(centered, 70).rotation).toBe(70)
})

test('a pinch keeps the proportions of the shape up to its limits', () => {
  const oval = { ...centered, width: 2, height: 1 }
  expect(pinchMask(oval, 'circle', 3)).toEqual({ width: 4, height: 2 })
  expect(pinchMask(oval, 'mirror', 3)).toEqual({ height: 3 })
  expect(pinchMask(oval, 'linear', 3)).toEqual({})
})

describe('a masked clip', () => {
  const target = { kind: 'clip', id: 'clip' } as const
  const project = insertClips(
    createProject({ id: 'p', name: 'Test', now: 0 }),
    [
      {
        clipId: 'clip',
        asset: {
          id: 'a',
          uri: 'file:///a.mp4',
          kind: 'video',
          durationUs: 6_000_000,
          width: 1920,
          height: 1080,
        },
      },
    ],
    0
  )
  const masked = setMask(project, target, { ...DEFAULT_MASK, shape: 'linear' })

  test('placing its mask keeps the shape and does nothing without one', () => {
    expect(placeMask(masked, target, { y: 0.7 }).clips[0]?.mask).toEqual({
      ...DEFAULT_MASK,
      shape: 'linear',
      y: 0.7,
    })
    expect(placeMask(project, target, { y: 0.7 })).toBe(project)
  })

  test('is shown whole while it is cropped', () => {
    expect(showUncropped(masked, 'clip').clips[0]?.mask).toBeUndefined()
    expect(showUncropped(masked, null)).toBe(masked)
  })
})
