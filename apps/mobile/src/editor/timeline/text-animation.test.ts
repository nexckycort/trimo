import { describe, expect, test } from 'bun:test'
import {
  type TextAnimation,
  textAnimationState,
  type TextAnimationState,
  textAnimationWindows,
  type TextLoop,
} from '@trimo/core'
import { animationWindowsUs, textAnimationAt } from './text-animation'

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
  new URL(
    '../../../../../packages/core/fixtures/text-animation/cases.json',
    import.meta.url
  )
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

describe('the text animation worklet matches the shared fixture', () => {
  test.each(cases.map((fixture) => [fixture.name, fixture] as const))(
    '%s',
    (_, fixture) => {
      fixture.samples.forEach((sample) => {
        const state = textAnimationAt(fixture, sample.timeUs)
        FIELDS.forEach((field) =>
          expect(state[field]).toBeCloseTo(sample.expected[field], 6)
        )
        expect(state.revealBy).toBe(sample.expected.revealBy)
        expect(state.cursor).toBe(sample.expected.cursor)
      })
    }
  )
})

describe('the text animation worklet matches core', () => {
  test('between the fixture samples too', () => {
    cases.forEach((fixture) => {
      expect(animationWindowsUs(fixture)).toEqual(textAnimationWindows(fixture))
      for (
        let timeUs = fixture.startUs - 100_000;
        timeUs <= fixture.endUs + 100_000;
        timeUs += 37_000
      )
        expect(textAnimationAt(fixture, timeUs)).toEqual(
          textAnimationState(fixture, timeUs)
        )
    })
  })
})
