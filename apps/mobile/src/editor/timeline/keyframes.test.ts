import { describe, expect, test } from 'bun:test'
import {
  evaluateTextPlacement,
  evaluateTransform,
  type Keyframe,
  keyframeAt,
  type Overlay,
  type TextOverlay,
  type Transform,
} from '@trimo/core'
import {
  clipKeyframeNear,
  nearestKeyframeUs,
  textPlacementAt,
  transformAt,
} from './keyframes'

type Case = {
  name: string
  startUs: number
  transform: Transform
  keyframes: Keyframe[]
  samples: { timeUs: number; expected: Transform }[]
}

const cases: Case[] = await Bun.file(
  new URL(
    '../../../../../packages/core/fixtures/keyframes/cases.json',
    import.meta.url
  )
).json()

const FIELDS = ['x', 'y', 'scale', 'rotation', 'opacity'] as const

const overlayFrom = (fixture: Case): Overlay => ({
  id: 'o',
  assetId: 'a',
  startUs: fixture.startUs,
  inUs: 0,
  outUs: 5_000_000,
  transform: fixture.transform,
  keyframes: fixture.keyframes,
  volume: 1,
})

const textFrom = (fixture: Case): TextOverlay => ({
  id: 't',
  text: 'Hi',
  startUs: fixture.startUs,
  endUs: fixture.startUs + 5_000_000,
  x: fixture.transform.x,
  y: fixture.transform.y,
  size: 0.06,
  color: '#ffffff',
  background: false,
  keyframes: fixture.keyframes.map((keyframe) => ({
    offsetUs: keyframe.offsetUs,
    x: keyframe.transform.x,
    y: keyframe.transform.y,
    size: keyframe.transform.scale / 10,
    easing: keyframe.easing,
  })),
  font: 'system',
  align: 'center',
  stroke: null,
  shadow: false,
  animIn: { kind: 'none', durationUs: 400_000 },
  animOut: { kind: 'none', durationUs: 400_000 },
})

describe('the worklet copy of the keyframe math', () => {
  cases.forEach((fixture) => {
    test(`matches the shared case: ${fixture.name}`, () => {
      const overlay = overlayFrom(fixture)
      fixture.samples.forEach((sample) => {
        const actual = transformAt(overlay, sample.timeUs)
        FIELDS.forEach((field) => {
          expect(actual[field]).toBeCloseTo(sample.expected[field], 9)
          expect(actual[field]).toBe(
            evaluateTransform(overlay, sample.timeUs)[field]
          )
        })
      })
    })

    test(`places texts like core: ${fixture.name}`, () => {
      const text = textFrom(fixture)
      fixture.samples.forEach((sample) => {
        expect(textPlacementAt(text, sample.timeUs)).toEqual(
          evaluateTextPlacement(text, sample.timeUs)
        )
      })
    })
  })

  test('finds the same keyframe as core', () => {
    const fixture = cases.at(3)
    if (!fixture) throw new Error('The shared cases changed')
    const overlay = overlayFrom(fixture)
    ;[-1_040_000, 0, 960_000, 1_060_000, 3_000_000].forEach((timeUs) => {
      const found = keyframeAt(overlay, timeUs, 50_000)
      expect(nearestKeyframeUs(overlay, timeUs, 50_000)).toBe(
        found ? overlay.startUs + found.offsetUs : null
      )
    })
  })
})

describe('clipKeyframeNear', () => {
  const clip = {
    startUs: 1_000_000,
    endUs: 3_000_000,
    keyframes: [
      { offsetUs: -500_000, easing: 'linear' },
      { offsetUs: 1_000_000, easing: 'linear' },
    ] as const,
  }

  test('finds a keyframe inside the clip', () => {
    expect(clipKeyframeNear(clip, 2_040_000, 50_000)).toBe(2_000_000)
  })

  test('ignores keyframes kept outside the clip after a split', () => {
    expect(clipKeyframeNear(clip, 520_000, 50_000)).toBeNull()
  })
})
