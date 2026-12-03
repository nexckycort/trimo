import { describe, expect, test } from 'bun:test'
import { type Clip, CLIP_FRAMING, layoutClips } from '@trimo/core'
import { canHostTransition, cutAt, cutCenterUs, showsCut } from './cut-geometry'

const clip = (id: string, durationUs: number, transitionUs?: number): Clip => ({
  id,
  assetId: id,
  inUs: 0,
  outUs: durationUs,
  volume: 1,
  filter: null,
  fadeInUs: 0,
  fadeOutUs: 0,
  speed: 1,
  reversed: null,
  ...CLIP_FRAMING,
  transition:
    transitionUs === undefined
      ? null
      : { kind: 'dissolve', durationUs: transitionUs },
})

describe('cut geometry', () => {
  test('a cut sits on the boundary between two clips', () => {
    const clips = layoutClips([clip('a', 2_000_000), clip('b', 2_000_000)])

    expect(cutCenterUs(clips, 0)).toBe(2_000_000)
  })

  test('a cut with a transition sits in the middle of the overlap', () => {
    const clips = layoutClips([
      clip('a', 2_000_000, 500_000),
      clip('b', 2_000_000),
    ])

    expect(cutCenterUs(clips, 0)).toBe(1_750_000)
  })

  test('a cut next to a very short clip hosts no transition', () => {
    const clips = layoutClips([clip('a', 2_000_000), clip('b', 150_000)])

    expect(canHostTransition(clips, 0)).toBe(false)
    expect(canHostTransition(clips, 1)).toBe(false)
  })

  test('hides the cuts on the edges of the selected clip', () => {
    const clips = layoutClips([
      clip('a', 2_000_000),
      clip('b', 2_000_000),
      clip('c', 2_000_000),
    ])

    expect(showsCut(clips, 0, 1)).toBe(false)
    expect(showsCut(clips, 1, 1)).toBe(false)
    expect(showsCut(clips, 1, 0)).toBe(true)
  })

  test('finds the cut under a tap within the tolerance', () => {
    const clips = layoutClips([
      clip('a', 2_000_000),
      clip('b', 2_000_000),
      clip('c', 2_000_000),
    ])

    expect(cutAt(clips, 4_100_000, 200_000, -1)).toBe(1)
    expect(cutAt(clips, 3_000_000, 200_000, -1)).toBe(-1)
  })
})
