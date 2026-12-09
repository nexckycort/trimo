import {
  insertClips,
  moveClip,
  splitClip,
  trimClip,
  type Asset,
  type Project,
} from '@trimo/core'
import { Schema } from 'effect'
import { Id, MediaRef, TimeUs, type WireMediaRef } from './parts.ts'

export const AddClip = Schema.Struct({
  op: Schema.Literal('add_clip'),
  media: MediaRef,
  id: Schema.optionalKey(Id),
  index: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  inUs: Schema.optionalKey(TimeUs),
  outUs: Schema.optionalKey(TimeUs),
})
export const MoveClip = Schema.Struct({
  op: Schema.Literal('move_clip'),
  clipId: Id,
  toIndex: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
})
export const TrimClip = Schema.Struct({
  op: Schema.Literal('trim_clip'),
  clipId: Id,
  edge: Schema.Literals(['start', 'end']),
  deltaUs: Schema.Number,
})
export const SplitClip = Schema.Struct({
  op: Schema.Literal('split_clip'),
  atUs: TimeUs,
  newClipId: Schema.optionalKey(Id),
})

export const clipOpSchemas = [AddClip, MoveClip, TrimClip, SplitClip] as const
export type ClipOp =
  | typeof AddClip.Type
  | typeof MoveClip.Type
  | typeof TrimClip.Type
  | typeof SplitClip.Type

export const handleClipOp = (
  project: Project,
  op: ClipOp,
  context: {
    media: (ref: WireMediaRef) => Asset | undefined
    newId: () => string
  }
): Project => {
  if (op.op === 'add_clip') {
    const asset = context.media(op.media)
    if (!asset || asset.kind === 'audio') return project
    const id = op.id ?? context.newId()
    const inserted = insertClips(
      project,
      [{ clipId: id, asset }],
      Number.MAX_SAFE_INTEGER
    )
    const positioned =
      op.index === undefined ? inserted : moveClip(inserted, id, op.index)
    const clip = positioned.clips.find((candidate) => candidate.id === id)
    if (!clip) return project
    const inUs = op.inUs ?? clip.inUs
    const outUs = op.outUs ?? clip.outUs
    return inUs === clip.inUs && outUs === clip.outUs
      ? positioned
      : {
          ...positioned,
          clips: positioned.clips.map((item) =>
            item === clip ? { ...item, inUs, outUs } : item
          ),
        }
  }
  if (op.op === 'move_clip') return moveClip(project, op.clipId, op.toIndex)
  if (op.op === 'trim_clip')
    return trimClip(project, op.clipId, op.edge, op.deltaUs)
  return splitClip(project, op.atUs, op.newClipId ?? context.newId())
}
