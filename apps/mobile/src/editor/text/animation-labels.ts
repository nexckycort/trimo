import type { TextAnimationKind, TextAnimationPhase } from '@trimo/core'
import { strings } from '@/i18n/strings'

const outKinds: Partial<Record<TextAnimationKind, string>> =
  strings.textStyle.outKinds

export const kindLabel = (phase: TextAnimationPhase, kind: TextAnimationKind) =>
  (phase === 'out' ? outKinds[kind] : undefined) ??
  strings.textStyle.kinds[kind]
