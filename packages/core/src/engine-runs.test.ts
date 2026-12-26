import { describe, expect, test } from 'bun:test'
import { NEUTRAL_ADJUSTMENTS, toEngineTimeline, unrolled } from './index.ts'
import { CLIP_TRANSFORM, createProject } from './project.ts'

const timeline = toEngineTimeline(createProject({ id: 'p', name: 'P', now: 0 }))
const overlay = {
  id: 'card',
  uri: 'a',
  kind: 'image' as const,
  startUs: 1_000,
  inUs: 0,
  outUs: 250,
  sourceDurationUs: 0,
  width: 16,
  height: 9,
  transform: CLIP_TRANSFORM,
  keyframes: [
    { offsetUs: 0, easing: 'linear' as const, transform: CLIP_TRANSFORM },
  ],
  volume: 0,
  adjust: NEUTRAL_ADJUSTMENTS,
  chroma: null,
  mask: null,
  blend: 'normal' as const,
  cutout: null,
  run: { uris: ['a', 'b', 'c', 'd'], everyUs: 100 },
}

describe('unrolled', () => {
  test('turns a run into the pictures it shows, one after another', () => {
    const { overlays } = unrolled({ ...timeline, overlays: [overlay] })
    expect(
      overlays.map(({ uri, startUs, outUs, keyframes }) => [
        uri,
        startUs,
        outUs,
        keyframes[0]?.offsetUs,
      ])
    ).toEqual([
      ['a', 1_000, 100, 0],
      ['b', 1_100, 100, -100],
      ['c', 1_200, 50, -200],
    ])
    expect(overlays.every(({ run }) => run === null)).toBe(true)
  })

  test('holds the last picture until the end', () => {
    const { overlays } = unrolled({
      ...timeline,
      overlays: [{ ...overlay, run: { uris: ['a', 'b'], everyUs: 100 } }],
    })
    expect(overlays.map(({ outUs }) => outUs)).toEqual([100, 150])
  })

  test('leaves a timeline without runs alone', () => {
    expect(unrolled(timeline)).toBe(timeline)
  })
})
