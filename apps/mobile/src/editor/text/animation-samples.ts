import type {
  AnimatedText,
  TextAnimationKind,
  TextAnimationPhase,
  TextLoopKind,
} from '@trimo/core'

export const CLOCK_US = 24_000_000
export const SETTLED_US = 1_000_000
const PHASE_US = 900_000
const HOLD_US = 1_400_000
const NONE = { kind: 'none', durationUs: 0 } as const

const samples = new Map<string, AnimatedText>()

const once = (key: string, create: () => AnimatedText) => {
  const known = samples.get(key)
  if (known) return known
  const sample = create()
  samples.set(key, sample)
  return sample
}

export const loopSample = (kind: TextLoopKind) =>
  once(`loop:${kind}`, () => ({
    startUs: -SETTLED_US,
    endUs: CLOCK_US * 2,
    animIn: NONE,
    animOut: NONE,
    animLoop: { kind, speed: 1 },
  }))

export const phaseSample = (
  phase: TextAnimationPhase,
  kind: TextAnimationKind
) =>
  once(`${phase}:${kind}`, () => {
    const animation = { kind, durationUs: PHASE_US, cursor: true }
    return phase === 'in'
      ? { startUs: 0, endUs: CLOCK_US, animIn: animation, animOut: NONE }
      : { startUs: 0, endUs: HOLD_US, animIn: NONE, animOut: animation }
  })
