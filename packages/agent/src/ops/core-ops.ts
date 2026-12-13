import {
  addImported,
  deleteAudioClip,
  deleteClip,
  deleteFilterSegment,
  deleteOverlay,
  deleteText,
  duplicateClip,
  setClipEnhanceVoice,
  setClipFades,
  setClipNoiseReduction,
  setClipSpeed,
  setClipVolume,
  setTransition,
  type Asset,
  type Project,
} from '@trimo/core'
import { Schema } from 'effect'
import {
  AudioCleanupFields,
  Id,
  MediaRef,
  TimeUs,
  type WireMediaRef,
} from './parts.ts'

export const AddMedia = Schema.Struct({
  op: Schema.Literal('add_media'),
  media: Schema.Array(MediaRef).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(50)
  ),
  atUs: Schema.optionalKey(TimeUs),
})
export const UpdateClip = Schema.Struct({
  op: Schema.Literal('update_clip'),
  clipId: Id,
  inUs: Schema.optionalKey(TimeUs),
  outUs: Schema.optionalKey(TimeUs),
  speed: Schema.optionalKey(Schema.Number),
  volume: Schema.optionalKey(Schema.Number),
  fadeInUs: Schema.optionalKey(TimeUs),
  fadeOutUs: Schema.optionalKey(TimeUs),
  ...AudioCleanupFields,
})
export const DuplicateClip = Schema.Struct({
  op: Schema.Literal('duplicate_clip'),
  clipId: Id,
  newClipId: Schema.optionalKey(Id),
})
export const DeleteItem = Schema.Struct({
  op: Schema.Literal('delete_item'),
  kind: Schema.Literals([
    'clip',
    'overlay',
    'audio',
    'text',
    'filter',
    'transition',
  ]),
  id: Id,
})
export const coreOpSchemas = [
  AddMedia,
  UpdateClip,
  DuplicateClip,
  DeleteItem,
] as const
export type CoreOp = (typeof coreOpSchemas)[number]['Type']
export const handleCoreOp = (
  project: Project,
  op: CoreOp,
  media: (ref: WireMediaRef) => Asset | undefined,
  newId: () => string
): Project => {
  if (op.op === 'add_media') {
    const assets = op.media
      .map(media)
      .filter(
        (asset): asset is NonNullable<typeof asset> => asset !== undefined
      )
    return addImported(project, assets, newId, op.atUs)
  }
  if (op.op === 'update_clip') {
    const clip = project.clips.find((item) => item.id === op.clipId)
    if (!clip) return project
    const inUs = op.inUs ?? clip.inUs
    const outUs = op.outUs ?? clip.outUs
    const offsetUs =
      (clip.reversed ? clip.outUs - outUs : inUs - clip.inUs) / clip.speed
    const trimmed =
      inUs === clip.inUs && outUs === clip.outUs
        ? project
        : {
            ...project,
            clips: project.clips.map((item) =>
              item === clip
                ? {
                    ...clip,
                    inUs,
                    outUs,
                    keyframes:
                      offsetUs === 0
                        ? clip.keyframes
                        : clip.keyframes.map((frame) => ({
                            ...frame,
                            offsetUs: Math.round(frame.offsetUs - offsetUs),
                          })),
                  }
                : item
            ),
          }
    const sped =
      op.speed === undefined
        ? trimmed
        : setClipSpeed(trimmed, op.clipId, op.speed)
    const volumed =
      op.volume === undefined ? sped : setClipVolume(sped, op.clipId, op.volume)
    const faded =
      op.fadeInUs === undefined && op.fadeOutUs === undefined
        ? volumed
        : setClipFades(volumed, op.clipId, {
            fadeInUs: op.fadeInUs ?? clip.fadeInUs,
            fadeOutUs: op.fadeOutUs ?? clip.fadeOutUs,
          })
    const cleaned =
      op.noiseReduction === undefined
        ? faded
        : setClipNoiseReduction(faded, op.clipId, op.noiseReduction)
    return op.enhanceVoice === undefined
      ? cleaned
      : setClipEnhanceVoice(cleaned, op.clipId, op.enhanceVoice)
  }
  if (op.op === 'duplicate_clip')
    return duplicateClip(project, op.clipId, op.newClipId ?? newId())
  if (op.kind === 'clip') return deleteClip(project, op.id)
  if (op.kind === 'overlay') return deleteOverlay(project, op.id)
  if (op.kind === 'audio') return deleteAudioClip(project, op.id)
  if (op.kind === 'text') return deleteText(project, op.id)
  if (op.kind === 'filter') return deleteFilterSegment(project, op.id)
  return setTransition(project, op.id, null)
}
