import { describe, expect, test } from 'bun:test'
import { DEFAULT_MASK, engineMask, MaskShape } from '@trimo/core'
import {
  dragMask,
  handlePoint,
  hasHandle,
  MASK_HANDLES,
  maskGrabAt,
  maskPath,
  maskView,
} from './mask-box-math'
import { liveMask } from './placed-mask'

const frame = { width: 360, height: 640 }
const stage = { x: 0, y: 0, ...frame }
const base = { width: 360, height: 200 }
const still = { x: 0.5, y: 0.5, scale: 1, rotation: 0 }
const centered = liveMask(DEFAULT_MASK)

describe('mask box', () => {
  test('the outline lies on the edge the engine draws, inside a turned clip', () => {
    const item = { x: 0.4, y: 0.6, scale: 1.5, rotation: 90 }
    const mask = {
      ...DEFAULT_MASK,
      x: 0.3,
      y: 0.7,
      width: 1.4,
      height: 0.6,
      rotation: 20,
    }
    const view = maskView(liveMask(mask), 'circle', item, base, frame)
    const engine = engineMask(mask, base)
    const points = [
      ...maskPath('circle', view).matchAll(/(-?[\d.]+) (-?[\d.]+)/g),
    ]
    expect(points.length).toBeGreaterThan(20)
    for (const [, x, y] of points) {
      const u = (Number(y) - 0.6 * frame.height) / (1.5 * base.width) + 0.5
      const v = -(Number(x) - 0.4 * frame.width) / (1.5 * base.height) + 0.5
      const row = ([a, b, c]: readonly [number, number, number]) =>
        a * u + b * v + c
      expect(Math.hypot(row(engine.toMaskX), row(engine.toMaskY))).toBeCloseTo(
        0.5,
        6
      )
    }
  })

  test('every handle of a shape can be grabbed where it is drawn', () => {
    for (const shape of MaskShape.literals) {
      const view = maskView(centered, shape, still, base, frame)
      for (const handle of MASK_HANDLES)
        expect(
          maskGrabAt(
            handlePoint(view, handle, 0.1, stage),
            view,
            shape,
            0.1,
            stage
          )
        ).toBe(hasHandle(shape, handle) ? handle : 'move')
      expect(maskGrabAt(view, view, shape, 0.1, stage)).toBe('move')
    }
  })

  test('dragging follows the pointer inside a scaled and turned clip', () => {
    const item = { ...still, scale: 2, rotation: 90 }
    const view = maskView(centered, 'circle', item, base, frame)
    const placed = dragMask(centered, view, 'move', view, { x: 0, y: 72 })
    const next = maskView(
      { ...centered, ...placed },
      'circle',
      item,
      base,
      frame
    )
    expect(next.x).toBeCloseTo(180, 6)
    expect(next.y).toBeCloseTo(392, 6)
  })
})
