import { describe, expect, test } from 'bun:test'
import { EFFECT_FLOATS, animatedEffect, writeEffect } from './effect.ts'

describe('writeEffect', () => {
  test('sends the canvas size, the clip time in seconds and the intensity', () => {
    const out = new Float32Array(EFFECT_FLOATS)
    writeEffect(
      out,
      { startUs: 2_000_000, effect: { kind: 'shake', intensity: 0.5 } },
      3_500_000,
      1080,
      1920
    )

    expect([...out]).toEqual([1080, 1920, 1.5, 0.5])
  })

  test('starts the clip time at zero', () => {
    const out = new Float32Array(EFFECT_FLOATS)
    writeEffect(
      out,
      { startUs: 2_000_000, effect: { kind: 'flash', intensity: 1 } },
      1_900_000,
      10,
      10
    )

    expect(out[2]).toBe(0)
  })
})

test('only effects that sample clip time keep stills animating', () => {
  expect(animatedEffect(null)).toBe(false)
  for (const kind of ['motionBlur', 'vignette', 'mirror'] as const)
    expect(animatedEffect({ kind, intensity: 1 })).toBe(false)
  for (const kind of [
    'flash',
    'shake',
    'glitch',
    'sparkle',
    'vhs',
    'zoomPulse',
  ] as const)
    expect(animatedEffect({ kind, intensity: 1 })).toBe(true)
})
