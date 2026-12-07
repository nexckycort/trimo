import { describe, expect, test } from 'bun:test'
import { EffectKind } from '@trimo/core'
import { EFFECT_FLOATS, effectShader, writeEffect } from './effect.ts'
import { fullscreen } from './shaders.ts'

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

describe('effectShader', () => {
  test('writes a body for every kind', () => {
    for (const kind of EffectKind.literals)
      expect(effectShader(kind, fullscreen)).toContain('color =')
  })
})
