import { describe, expect, test } from 'bun:test'
import {
  type EngineText,
  evaluateTextPlacement,
  type TextAnimationKind,
  type TextAnimationState,
  textAnimationState,
} from '@trimo/core'
import {
  createPlacement,
  isMoving,
  maxSizeOf,
  place,
  timingOf,
} from './placement.ts'

const KINDS: TextAnimationKind[] = [
  'none',
  'fade',
  'slideUp',
  'slideDown',
  'pop',
  'typewriter',
  'bounce',
]

const text = (overrides: Partial<EngineText> = {}): EngineText => ({
  id: 't',
  text: 'Hello',
  startUs: 1_000_000,
  endUs: 3_000_000,
  x: 0.3,
  y: 0.7,
  size: 0.06,
  color: '#ffffff',
  background: false,
  keyframes: [],
  font: 'system',
  align: 'center',
  stroke: null,
  shadow: false,
  animIn: { kind: 'none', durationUs: 400_000 },
  animOut: { kind: 'none', durationUs: 400_000 },
  animLoop: { kind: 'none', speed: 1 },
  spans: [],
  ...overrides,
})

const times = Array.from(
  { length: 41 },
  (_, index) => 1_000_000 + index * 50_000
)

describe('place', () => {
  test.each(
    KINDS.flatMap((animIn) => KINDS.map((animOut) => [animIn, animOut]))
  )('matches core for %s in and %s out', (animIn, animOut) => {
    const value = text({
      animIn: { kind: animIn, durationUs: 600_000 },
      animOut: { kind: animOut, durationUs: 1_800_000 },
    })
    const timing = timingOf(value)
    const out = createPlacement()
    times.forEach((timeUs) => {
      const expected = textAnimationState(value, timeUs)
      place(out, value, timing, timeUs)
      expect(out.opacity).toBeCloseTo(expected.opacity, 10)
      expect(out.scale).toBeCloseTo(expected.scale, 10)
      expect(out.x).toBeCloseTo(value.x + expected.dx, 10)
      expect(out.y).toBeCloseTo(value.y + expected.dy, 10)
      expect(out.revealFraction).toBeCloseTo(expected.revealFraction, 10)
    })
  })

  test('follows keyframes relative to the largest size', () => {
    const value = text({
      keyframes: [
        { offsetUs: 0, x: 0.1, y: 0.2, size: 0.04, easing: 'easeInOut' },
        { offsetUs: 1_000_000, x: 0.9, y: 0.8, size: 0.08, easing: 'linear' },
        { offsetUs: 1_500_000, x: 0.5, y: 0.5, size: 0.06, easing: 'hold' },
      ],
    })
    const timing = timingOf(value)
    expect(maxSizeOf(value)).toBe(0.08)
    const out = createPlacement()
    times.forEach((timeUs) => {
      const expected = evaluateTextPlacement(value, timeUs)
      place(out, value, timing, timeUs)
      expect(out.x).toBeCloseTo(expected.x, 10)
      expect(out.y).toBeCloseTo(expected.y, 10)
      expect(out.scale).toBeCloseTo(expected.size / 0.08, 10)
    })
  })

  test('marks only animation windows and keyframed texts as moving', () => {
    const fading = text({
      animIn: { kind: 'fade', durationUs: 400_000 },
      animOut: { kind: 'fade', durationUs: 400_000 },
    })
    const timing = timingOf(fading)
    expect(isMoving(fading, timing, 1_100_000)).toBe(true)
    expect(isMoving(fading, timing, 2_000_000)).toBe(false)
    expect(isMoving(fading, timing, 2_700_000)).toBe(true)
    const still = text()
    expect(isMoving(still, timingOf(still), 1_000_000)).toBe(false)
  })

  test('flags revealed texts for a reveal map', () => {
    expect(timingOf(text()).reveals).toBe(false)
    expect(
      timingOf(text({ animOut: { kind: 'typewriter', durationUs: 500_000 } }))
        .reveals
    ).toBe(true)
    expect(
      timingOf(text({ animIn: { kind: 'words', durationUs: 500_000 } })).reveals
    ).toBe(true)
  })

  test('keeps loops and a blinking cursor moving between the windows', () => {
    const looping = text({ animLoop: { kind: 'pulse', speed: 1 } })
    expect(isMoving(looping, timingOf(looping), 2_000_000)).toBe(true)
    const typed = text({
      animIn: { kind: 'typewriter', durationUs: 500_000, cursor: true },
    })
    expect(isMoving(typed, timingOf(typed), 2_000_000)).toBe(true)
  })
})

type Fixture = Pick<
  EngineText,
  'startUs' | 'endUs' | 'animIn' | 'animOut' | 'animLoop'
> & {
  name: string
  samples: { timeUs: number; expected: TextAnimationState }[]
}

const fixtures: Fixture[] = await Bun.file(
  new URL('../../../core/fixtures/text-animation/cases.json', import.meta.url)
).json()

describe('the shared animation fixture', () => {
  test.each(fixtures.map((fixture) => [fixture.name, fixture] as const))(
    '%s',
    (_, fixture) => {
      const value = text({
        startUs: fixture.startUs,
        endUs: fixture.endUs,
        animIn: fixture.animIn,
        animOut: fixture.animOut,
        animLoop: fixture.animLoop ?? { kind: 'none', speed: 1 },
      })
      const timing = timingOf(value)
      const out = createPlacement()
      fixture.samples.forEach(({ timeUs, expected }) => {
        place(out, value, timing, timeUs)
        Object.entries(expected).forEach(([field, wanted]) => {
          if (typeof wanted === 'number')
            expect(out).toHaveProperty(field, expect.closeTo(wanted, 5))
          else expect(out).toHaveProperty(field, wanted)
        })
      })
    }
  )
})
