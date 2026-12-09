import {
  ADJUSTMENT_KEYS,
  chooseClipFilter,
  resetAdjustments,
  setAdjustment,
  setClipEffect,
  setClipEffectIntensity,
  setClipFilterIntensity,
  setClipAnimation,
  setClipCrop,
  flipClip,
  rotateClip,
  fitClip,
  fillClip,
  setClipTransformAt,
  layoutClips,
  DEFAULT_CLIP_ANIMATION_US,
  ClipAnimationKind,
  Crop,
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
const transform = Schema.Struct({
  x: Schema.optional(Schema.Number),
  y: Schema.optional(Schema.Number),
  scale: Schema.optional(Schema.Number),
  rotation: Schema.optional(Schema.Number),
  opacity: Schema.optional(Schema.Number),
})
const animation = Schema.Union([
  Schema.Struct({
    kind: ClipAnimationKind,
    durationUs: Schema.optional(Schema.Int),
  }),
  Schema.Null,
])
export const SetClipFraming = Schema.Struct({
  op: Schema.Literal('set_clip_framing'),
  clipId: Id,
  atUs: Schema.optional(Schema.Int),
  crop: Schema.optional(Crop),
  flip: Schema.optional(Schema.Literals(['x', 'y'])),
  rotate90: Schema.optional(Schema.Boolean),
  fit: Schema.optional(Schema.Literals(['fit', 'fill'])),
  transform: Schema.optional(transform),
})
export const SetClipAnimation = Schema.Struct({
  op: Schema.Literal('set_clip_animation'),
  clipId: Id,
  phase: Schema.Literals(['in', 'out']),
  animation,
})
export const lookTransitionSchemas = [
  SetClipLook,
  SetTransition,
  SetClipFraming,
  SetClipAnimation,
] as const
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
  if (op.op === 'set_clip_animation')
    return setClipAnimation(
      project,
      op.clipId,
      op.phase,
      op.animation && {
        kind: op.animation.kind,
        durationUs: op.animation.durationUs ?? DEFAULT_CLIP_ANIMATION_US,
      }
    )
  if (op.op === 'set_clip_framing') {
    const atUs =
      op.atUs ??
      layoutClips(project.clips).find((clip) => clip.id === op.clipId)
        ?.startUs ??
      0
    const cropped = op.crop ? setClipCrop(project, op.clipId, op.crop) : project
    const flipped = op.flip ? flipClip(cropped, op.clipId, op.flip) : cropped
    const rotated = op.rotate90 ? rotateClip(flipped, op.clipId, atUs) : flipped
    const fitted =
      op.fit === 'fit'
        ? fitClip(rotated, op.clipId, atUs)
        : op.fit === 'fill'
          ? fillClip(rotated, op.clipId, atUs)
          : rotated
    return op.transform
      ? setClipTransformAt(
          fitted,
          op.clipId,
          atUs,
          cleanTransform(op.transform)
        )
      : fitted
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

const cleanTransform = (
  value: NonNullable<
    Extract<LookTransitionOp, { op: 'set_clip_framing' }>['transform']
  >
) => ({
  ...(value.x !== undefined && { x: value.x }),
  ...(value.y !== undefined && { y: value.y }),
  ...(value.scale !== undefined && { scale: value.scale }),
  ...(value.rotation !== undefined && { rotation: value.rotation }),
  ...(value.opacity !== undefined && { opacity: value.opacity }),
})
