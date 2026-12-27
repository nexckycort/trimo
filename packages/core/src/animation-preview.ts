import { type TextAnimationKind, TextLoopKind } from './project.ts'

export const IN_KINDS: readonly TextAnimationKind[] = [
  'none',
  'fade',
  'typewriter',
  'words',
  'pop',
  'zoom',
  'bounce',
  'slideUp',
  'slideDown',
  'slideLeft',
  'slideRight',
  'blur',
  'spin',
  'glow',
]

export const OUT_KINDS: readonly TextAnimationKind[] = [
  'none',
  'fade',
  'typewriter',
  'words',
  'zoom',
  'pop',
  'bounce',
  'slideUp',
  'slideDown',
  'slideLeft',
  'slideRight',
  'blur',
  'spin',
  'glow',
]

export const LOOP_KINDS = TextLoopKind.literals

const LEAD_US = 300_000

type Span = { startUs: number; endUs: number }
type Windows = { inUs: number; outUs: number }

export const animationPreviewRange = (
  span: Span,
  windows: Windows,
  phase: 'in' | 'out' | 'loop',
  loopUs = 2_500_000
) => {
  if (phase === 'in')
    return {
      fromUs: span.startUs,
      toUs: Math.min(span.endUs, span.startUs + windows.inUs + LEAD_US),
    }
  if (phase === 'out')
    return {
      fromUs: Math.max(span.startUs, span.endUs - windows.outUs - LEAD_US),
      toUs: span.endUs,
    }
  const fromUs = span.startUs + windows.inUs
  return {
    fromUs,
    toUs: Math.min(
      Math.max(fromUs, span.endUs - windows.outUs),
      fromUs + loopUs
    ),
  }
}
