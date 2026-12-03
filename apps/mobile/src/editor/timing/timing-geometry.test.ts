import { describe, expect, test } from 'bun:test'
import { CLIP_FRAMING, layoutClips } from '@trimo/core'
import {
  clipIndexAt,
  clipSourceUs,
  IDLE_REORDER,
  reorderShiftUs,
  reorderTarget,
} from './timing-geometry'

const clip = (id: string, lengthUs: number) => ({
  id,
  assetId: id,
  inUs: 0,
  outUs: lengthUs,
  volume: 1,
  filter: null,
  fadeInUs: 0,
  fadeOutUs: 0,
  speed: 1,
  reversed: null,
  ...CLIP_FRAMING,
})

const clips = layoutClips([
  clip('a', 1_000_000),
  clip('b', 2_000_000),
  clip('c', 1_000_000),
])

describe('clipSourceUs', () => {
  test('maps timeline offsets through the speed', () => {
    expect(clipSourceUs({ ...clip('a', 4_000_000), speed: 2 }, 500_000)).toBe(
      1_000_000
    )
  })

  test('runs backwards for a reversed clip', () => {
    const reversed = {
      ...clip('a', 4_000_000),
      reversed: { assetId: 'r', inUs: 0, outUs: 4_000_000 },
    }

    expect(clipSourceUs(reversed, 1_000_000)).toBe(3_000_000)
  })
})

describe('clip reorder', () => {
  test('finds the clip under a time', () => {
    expect(clipIndexAt(clips, 1_500_000)).toBe(1)
    expect(clipIndexAt(clips, 9_000_000)).toBe(-1)
  })

  test('a clip that has not moved keeps its index', () => {
    expect(reorderTarget(clips, 1, 0)).toBe(1)
  })

  test('dragging past a neighbour’s middle swaps them', () => {
    expect(reorderTarget(clips, 0, 1_600_000)).toBe(1)
    expect(reorderTarget(clips, 0, 2_600_000)).toBe(2)
    expect(reorderTarget(clips, 2, -3_100_000)).toBe(0)
  })

  test('neighbours make room for the lifted clip', () => {
    const reorder = { clipId: 'a', index: 0, toIndex: 2, offsetUs: 3_000_000 }

    expect(
      clips.map((_, index) => reorderShiftUs(reorder, clips, index))
    ).toEqual([3_000_000, -1_000_000, -1_000_000])
  })

  test('nothing shifts while idle', () => {
    expect(reorderShiftUs(IDLE_REORDER, clips, 1)).toBe(0)
  })

  test('a reorder already committed no longer shifts anything', () => {
    const stale = { clipId: 'c', index: 0, toIndex: 2, offsetUs: 3_000_000 }

    expect(reorderShiftUs(stale, clips, 1)).toBe(0)
  })
})
