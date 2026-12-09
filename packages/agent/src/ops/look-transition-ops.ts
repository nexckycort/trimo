import {
  ADJUSTMENT_KEYS,
  chooseClipFilter,
  resetAdjustments,
  setAdjustment,
  setClipEffect,
  setClipEffectIntensity,
  setClipFilterIntensity,
  setTransition,
  setTransitionForAll,
  DEFAULT_TRANSITION_US,
  FilterKind,
  EffectKind,
  TransitionKind,
  type Project,
} from '@trimo/core'
import { Schema } from 'effect'
import { Id } from './parts.ts'

const Adjust = Schema.Struct(
  Object.fromEntries(
    ADJUSTMENT_KEYS.map((key) => [key, Schema.optional(Schema.Number)])
  )
)
const intensity = Schema.Number.check(
  Schema.isBetween({ minimum: 0, maximum: 1 })
)
export const SetClipLook = Schema.Struct({
  op: Schema.Literal('set_clip_look'),
  clipId: Schema.Union([Id, Schema.Literal('*')]),
  filter: Schema.optional(Schema.Union([FilterKind, Schema.Null])),
  filterIntensity: Schema.optional(intensity),
  resetAdjust: Schema.optional(Schema.Boolean),
  adjust: Schema.optional(Adjust),
  effect: Schema.optional(Schema.Union([EffectKind, Schema.Null])),
  effectIntensity: Schema.optional(intensity),
})
export const SetTransition = Schema.Struct({
  op: Schema.Literal('set_transition'),
  clipId: Schema.Union([Id, Schema.Literal('*')]),
  transition: Schema.Union([
    Schema.Struct({
      kind: TransitionKind,
      durationUs: Schema.optional(Schema.Int),
    }),
    Schema.Null,
  ]),
})
export const lookTransitionSchemas = [SetClipLook, SetTransition] as const
export type LookTransitionOp = (typeof lookTransitionSchemas)[number]['Type']
export const handleLookTransition = (
  project: Project,
  op: LookTransitionOp
): Project => {
  if (op.op === 'set_transition') {
    const transition = op.transition && {
      ...op.transition,
      durationUs: op.transition.durationUs ?? DEFAULT_TRANSITION_US,
    }
    return op.clipId === '*'
      ? setTransitionForAll(project, transition)
      : setTransition(project, op.clipId, transition)
  }
  const ids =
    op.clipId === '*' ? project.clips.map((clip) => clip.id) : [op.clipId]
  return ids.reduce((current, id) => {
    const filtered =
      op.filter === undefined
        ? current
        : chooseClipFilter(current, id, op.filter)
    const intensitySet =
      op.filterIntensity === undefined
        ? filtered
        : setClipFilterIntensity(filtered, id, op.filterIntensity)
    const reset = op.resetAdjust
      ? resetAdjustments(intensitySet, { kind: 'clip', id })
      : intensitySet
    const adjusted = ADJUSTMENT_KEYS.reduce((next, key) => {
      const value = op.adjust?.[key]
      return value === undefined
        ? next
        : setAdjustment(next, { kind: 'clip', id }, key, value)
    }, reset)
    const effected =
      op.effect === undefined
        ? adjusted
        : setClipEffect(adjusted, id, op.effect)
    return op.effectIntensity === undefined
      ? effected
      : setClipEffectIntensity(effected, id, op.effectIntensity)
  }, project)
}
