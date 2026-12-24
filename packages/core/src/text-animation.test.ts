import { describe, expect, test } from 'bun:test'
import type { TextAnimation, TextLoop } from './project.ts'
import {
  revealedCharacters,
  textAnimationState,
  type TextAnimationState,
  textAnimationWindows,
} from './text-animation.ts'

type Case = {
  name: string
  startUs: number
  endUs: number
  animIn: TextAnimation
  animOut: TextAnimation
  animLoop?: TextLoop
  samples: { timeUs: number; expected: TextAnimationState }[]
}

const cases: Case[] = await Bun.file(
  new URL('../fixtures/text-animation/cases.json', import.meta.url)
).json()

const FIELDS = [
  'opacity',
  'dx',
  'dy',
  'scale',
  'rotation',
  'blur',
  'glow',
  'wave',
  'wavePhase',
  'revealFraction',
] as const

describe('textAnimationState matches the shared fixture', () => {
  test.each(cases.map((fixture) => [fixture.name, fixture] as const))(
    '%s',
    (_, fixture) => {
      fixture.samples.forEach((sample) => {
        const state = textAnimationState(fixture, sample.timeUs)
        FIELDS.forEach((field) =>
          expect(state[field]).toBeCloseTo(sample.expected[field], 6)
        )
        expect(state.revealBy).toBe(sample.expected.revealBy)
        expect(state.cursor).toBe(sample.expected.cursor)
      })
    }
  )
})

const span = (animIn: TextAnimation, animOut: TextAnimation) =>
  textAnimationWindows({ startUs: 0, endUs: 1_000_000, animIn, animOut })

describe('textAnimationWindows', () => {
  test('a missing animation takes no time', () => {
    expect(
      span(
        { kind: 'none', durationUs: 400_000 },
        { kind: 'fade', durationUs: 300_000 }
      )
    ).toEqual({ inUs: 0, outUs: 300_000 })
  })

  test('animations longer than the text are shrunk in proportion', () => {
    expect(
      span(
        { kind: 'pop', durationUs: 1_500_000 },
        { kind: 'fade', durationUs: 500_000 }
      )
    ).toEqual({ inUs: 750_000, outUs: 250_000 })
  })
})

describe('revealedCharacters', () => {
  test('counts whole characters and stays in range', () => {
    expect(revealedCharacters(0.5, 5)).toBe(2)
    expect(revealedCharacters(1, 5)).toBe(5)
    expect(revealedCharacters(-1, 5)).toBe(0)
    expect(revealedCharacters(2, 5)).toBe(5)
  })
})
