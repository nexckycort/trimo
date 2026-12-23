import type {
  TextAnimationKind,
  TextAnimationPhase,
  TextLoopKind,
} from '@trimo/core'
import { strings } from '@/i18n/strings'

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

export const LOOP_KINDS: readonly TextLoopKind[] = [
  'none',
  'pulse',
  'float',
  'blink',
  'shake',
  'bounce',
  'wave',
  'glow',
]

const outKinds: Partial<Record<TextAnimationKind, string>> =
  strings.textStyle.outKinds

export const kindLabel = (phase: TextAnimationPhase, kind: TextAnimationKind) =>
  (phase === 'out' ? outKinds[kind] : undefined) ??
  strings.textStyle.kinds[kind]
