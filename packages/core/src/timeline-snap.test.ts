import { describe, expect, test } from 'bun:test'
import { videoAsset } from './fixtures.test-support.ts'
import { createProject } from './project.ts'
import {
  nearestTargetUs,
  reorderShiftUs,
  reorderTarget,
  snapDeltaUs,
} from './timeline-snap.ts'
import { insertClips, layoutClips } from './timeline.ts'

describe('snapDeltaUs', () => {
  const targets = [1_000_000, 5_000_000]

  test('moving snaps the nearer edge to a target', () => {
    expect(
      snapDeltaUs(-1_950_000, 'move', 3_000_000, 4_000_000, targets, 100_000)
    ).toBe(-2_000_000)
    expect(
      snapDeltaUs(940_000, 'move', 3_000_000, 4_000_000, targets, 100_000)
    ).toBe(1_000_000)
  })

  test('trimming snaps only the dragged edge', () => {
    expect(
      snapDeltaUs(940_000, 'start', 3_000_000, 4_000_000, targets, 100_000)
    ).toBe(940_000)
    expect(
      snapDeltaUs(940_000, 'end', 3_000_000, 4_000_000, targets, 100_000)
    ).toBe(1_000_000)
  })

  test('leaves a drag far from every target alone', () => {
    expect(
      snapDeltaUs(500_000, 'move', 3_000_000, 4_000_000, targets, 100_000)
    ).toBe(500_000)
    expect(
      snapDeltaUs(500_000, 'move', 3_000_000, 4_000_000, [], 100_000)
    ).toBe(500_000)
  })
})

describe('nearestTargetUs', () => {
  test('pulls a time onto the closest target within reach', () => {
    expect(nearestTargetUs(1_950_000, [0, 2_000_000], 100_000)).toBe(2_000_000)
    expect(nearestTargetUs(30_000, [0, 2_000_000], 100_000)).toBe(0)
  })

  test('leaves a time away from every target alone', () => {
    expect(nearestTargetUs(1_000_000, [0, 2_000_000], 100_000)).toBeNull()
  })
})

describe('reorder', () => {
  const project = insertClips(
    createProject({ id: 'p', name: 'p', now: 0 }),
    [
      { clipId: 'a', asset: videoAsset('a', 1_000_000) },
      { clipId: 'b', asset: videoAsset('b', 2_000_000) },
      { clipId: 'c', asset: videoAsset('c', 3_000_000) },
    ],
    0
  )
  const clips = layoutClips(project.clips)

  test('a clip that barely moves keeps its place', () => {
    expect(reorderTarget(clips, 1, 0)).toBe(1)
  })

  test('dragging past a neighbour’s middle swaps them', () => {
    expect(reorderTarget(clips, 0, 1_600_000)).toBe(1)
    expect(reorderTarget(clips, 0, 4_600_000)).toBe(2)
    expect(reorderTarget(clips, 2, -3_100_000)).toBe(0)
  })

  test('neighbours make room for the lifted clip', () => {
    const reorder = { index: 0, toIndex: 2, offsetUs: 5_000_000 }
    expect(
      clips.map((_, index) => reorderShiftUs(reorder, clips, index))
    ).toEqual([5_000_000, -1_000_000, -1_000_000])
  })
})
