import { describe, expect, test } from 'bun:test'
import {
  animationPreviewRange,
  IN_KINDS,
  OUT_KINDS,
} from './animation-preview.ts'
import { TextAnimationKind } from './project.ts'

test('both animation menus include every supported text animation', () => {
  expect(IN_KINDS.toSorted()).toEqual(TextAnimationKind.literals.toSorted())
  expect(OUT_KINDS.toSorted()).toEqual(TextAnimationKind.literals.toSorted())
})

const span = { startUs: 2_000_000, endUs: 6_000_000 }
const windows = { inUs: 500_000, outUs: 700_000 }

describe('animationPreviewRange', () => {
  test('the in phase plays from the start to just after the animation', () => {
    expect(animationPreviewRange(span, windows, 'in')).toEqual({
      fromUs: 2_000_000,
      toUs: 2_800_000,
    })
  })

  test('the out phase plays from just before the animation to the end', () => {
    expect(animationPreviewRange(span, windows, 'out')).toEqual({
      fromUs: 5_000_000,
      toUs: 6_000_000,
    })
  })

  test('a loop plays between the windows for a couple of seconds', () => {
    expect(animationPreviewRange(span, windows, 'loop')).toEqual({
      fromUs: 2_500_000,
      toUs: 5_000_000,
    })
  })

  test('the loop can use a shorter preview duration', () => {
    expect(animationPreviewRange(span, windows, 'loop', 2_000_000).toUs).toBe(
      4_500_000
    )
  })

  test('a short clip never plays outside its span', () => {
    const short = { startUs: 0, endUs: 400_000 }
    expect(animationPreviewRange(short, windows, 'in').toUs).toBe(400_000)
    expect(animationPreviewRange(short, windows, 'out').fromUs).toBe(0)
  })
})
