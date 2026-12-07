import { describe, expect, test } from 'bun:test'
import { KEYFRAME_SNAP_US } from '@trimo/core'
import { keyframeLitChanged } from './draw-shapes'

describe('keyframeLitChanged', () => {
  test('ignores playhead moves that keep every keyframe lit or unlit', () => {
    expect(keyframeLitChanged([1_000_000], 0, 500_000)).toBe(false)
    expect(
      keyframeLitChanged([1_000_000], 1_000_000, 1_000_000 + KEYFRAME_SNAP_US)
    ).toBe(false)
    expect(keyframeLitChanged([], 0, 5_000_000)).toBe(false)
  })

  test('reports a keyframe the playhead reaches or leaves', () => {
    expect(keyframeLitChanged([1_000_000], 0, 1_000_000)).toBe(true)
    expect(keyframeLitChanged([1_000_000], 1_000_000, 2_000_000)).toBe(true)
  })
})
