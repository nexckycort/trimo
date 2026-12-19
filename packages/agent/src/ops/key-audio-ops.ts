import {
  addAudioClip,
  addKeyframe,
  addVideoAudio,
  moveAudioClip,
  removeKeyframe,
  type Asset,
  setAudioClipDuck,
  setAudioClipEnhanceVoice,
  setAudioClipFades,
  setAudioClipNoiseReduction,
  setAudioClipVoice,
  setAudioClipVolume,
  setClipTransformAt,
  setKeyframeEasing,
  setTextPlacementAt,
  setTransformAt,
  Easing,
  type Project,
} from '@trimo/core'
import { Schema } from 'effect'
import {
  AudioClipCleanupFields,
  cleanTransform,
  Id,
  MediaRef,
  TimeUs,
  type WireMediaRef,
} from './parts.ts'

const TransformPatch = Schema.Struct({
  x: Schema.optionalKey(Schema.Number),
  y: Schema.optionalKey(Schema.Number),
  scale: Schema.optionalKey(Schema.Number),
  rotation: Schema.optionalKey(Schema.Number),
  opacity: Schema.optionalKey(Schema.Number),
})
const Placement = Schema.Struct({
  x: Schema.optionalKey(Schema.Number),
  y: Schema.optionalKey(Schema.Number),
  size: Schema.optionalKey(Schema.Number),
})
const Target = Schema.Struct({
  kind: Schema.Literals(['clip', 'overlay', 'text']),
  id: Id,
})
export const SetKeyframe = Schema.Struct({
  op: Schema.Literal('set_keyframe'),
  target: Target,
  atUs: TimeUs,
  transform: Schema.optionalKey(TransformPatch),
  placement: Schema.optionalKey(Placement),
  easing: Schema.optionalKey(Easing),
})
export const RemoveKeyframe = Schema.Struct({
  op: Schema.Literal('remove_keyframe'),
  target: Target,
  atUs: TimeUs,
})
export const AddAudio = Schema.Struct({
  op: Schema.Literal('add_audio'),
  media: MediaRef,
  startUs: TimeUs,
  id: Schema.optionalKey(Id),
  track: Schema.optionalKey(
    Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 2 }))
  ),
  inUs: Schema.optionalKey(TimeUs),
  outUs: Schema.optionalKey(TimeUs),
  volume: Schema.optionalKey(Schema.Number),
  fadeInUs: Schema.optionalKey(TimeUs),
  fadeOutUs: Schema.optionalKey(TimeUs),
  ...AudioClipCleanupFields,
})
export const UpdateAudio = Schema.Struct({
  op: Schema.Literal('update_audio'),
  audioId: Id,
  startUs: Schema.optionalKey(TimeUs),
  track: Schema.optionalKey(
    Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 2 }))
  ),
  inUs: Schema.optionalKey(TimeUs),
  outUs: Schema.optionalKey(TimeUs),
  volume: Schema.optionalKey(Schema.Number),
  fadeInUs: Schema.optionalKey(TimeUs),
  fadeOutUs: Schema.optionalKey(TimeUs),
  ...AudioClipCleanupFields,
})
export const keyAudioSchemas = [
  SetKeyframe,
  RemoveKeyframe,
  AddAudio,
  UpdateAudio,
] as const
export type KeyAudioOp = (typeof keyAudioSchemas)[number]['Type']
export const handleKeyAudio = (
  project: Project,
  op: KeyAudioOp,
  media: (ref: WireMediaRef) => Asset | undefined,
  newId: () => string
): Project => {
  if (op.op === 'set_keyframe' || op.op === 'remove_keyframe') {
    const added =
      op.op === 'set_keyframe'
        ? addKeyframe(project, op.target, op.atUs)
        : project
    const transformed =
      op.op === 'set_keyframe' && op.transform
        ? op.target.kind === 'clip'
          ? setClipTransformAt(
              added,
              op.target.id,
              op.atUs,
              cleanTransform(op.transform)
            )
          : op.target.kind === 'overlay'
            ? setTransformAt(
                added,
                op.target.id,
                op.atUs,
                cleanTransform(op.transform)
              )
            : added
        : added
    const placed =
      op.op === 'set_keyframe' && op.placement && op.target.kind === 'text'
        ? setTextPlacementAt(
            transformed,
            op.target.id,
            op.atUs,
            cleanPlacement(op.placement)
          )
        : transformed
    const eased =
      op.op === 'set_keyframe' && op.easing
        ? setKeyframeEasing(placed, op.target, op.atUs, op.easing)
        : placed
    return op.op === 'remove_keyframe'
      ? removeKeyframe(project, op.target, op.atUs)
      : eased
  }
  const existing =
    op.op === 'update_audio'
      ? project.audioClips.find((clip) => clip.id === op.audioId)
      : undefined
  const id = op.op === 'add_audio' ? (op.id ?? newId()) : op.audioId
  const asset = op.op === 'add_audio' ? media(op.media) : undefined
  const added =
    op.op === 'add_audio' && asset
      ? (asset.kind === 'video' ? addVideoAudio : addAudioClip)(
          project,
          asset,
          id,
          op.startUs
        )
      : project
  const clip = existing ?? added.audioClips.find((item) => item.id === id)
  if (!clip) return added
  const inUs = op.inUs ?? clip.inUs
  const outUs = op.outUs ?? clip.outUs
  const trimmed =
    inUs === clip.inUs && outUs === clip.outUs
      ? added
      : {
          ...added,
          audioClips: added.audioClips.map((item) =>
            item.id === id ? { ...item, inUs, outUs } : item
          ),
        }
  const positioned = moveAudioClip(
    trimmed,
    id,
    op.startUs ?? clip.startUs,
    op.track
  )
  const volume =
    op.volume === undefined
      ? positioned
      : setAudioClipVolume(positioned, id, op.volume)
  const faded =
    op.fadeInUs === undefined && op.fadeOutUs === undefined
      ? volume
      : setAudioClipFades(volume, id, {
          fadeInUs: op.fadeInUs ?? clip.fadeInUs,
          fadeOutUs: op.fadeOutUs ?? clip.fadeOutUs,
        })
  return cleanUp(faded, id, op)
}

const cleanUp = (
  project: Project,
  id: string,
  op: Pick<
    Extract<KeyAudioOp, { op: 'update_audio' }>,
    'noiseReduction' | 'enhanceVoice' | 'voice' | 'duck'
  >
) => {
  const reduced =
    op.noiseReduction === undefined
      ? project
      : setAudioClipNoiseReduction(project, id, op.noiseReduction)
  const enhanced =
    op.enhanceVoice === undefined
      ? reduced
      : setAudioClipEnhanceVoice(reduced, id, op.enhanceVoice)
  const voiced =
    op.voice === undefined
      ? enhanced
      : setAudioClipVoice(enhanced, id, op.voice)
  return op.duck === undefined ? voiced : setAudioClipDuck(voiced, id, op.duck)
}

const cleanPlacement = (
  value: NonNullable<Extract<KeyAudioOp, { op: 'set_keyframe' }>['placement']>
) => ({
  ...(value.x !== undefined && { x: value.x }),
  ...(value.y !== undefined && { y: value.y }),
  ...(value.size !== undefined && { size: value.size }),
})
