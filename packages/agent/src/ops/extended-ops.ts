import {
  duplicateText,
  extractClipAudio,
  moveClipToOverlay,
  setClipStabilization,
  type Project,
} from '@trimo/core'
import { Schema } from 'effect'
import { Id } from './parts.ts'

export const SetStabilization = Schema.Struct({
  op: Schema.Literal('set_stabilization'),
  clipId: Id,
  level: Schema.Union([
    Schema.Literal('low'),
    Schema.Literal('medium'),
    Schema.Literal('high'),
    Schema.Null,
  ]),
})
export const ClipToOverlay = Schema.Struct({
  op: Schema.Literal('clip_to_overlay'),
  clipId: Id,
  overlayId: Schema.optional(Id),
})
export const ExtractAudio = Schema.Struct({
  op: Schema.Literal('extract_audio'),
  clipId: Id,
  audioId: Schema.optional(Id),
})
export const DuplicateText = Schema.Struct({
  op: Schema.Literal('duplicate_text'),
  textId: Id,
  newTextId: Schema.optional(Id),
})

export const extendedOpSchemas = [
  SetStabilization,
  ClipToOverlay,
  ExtractAudio,
  DuplicateText,
] as const
export type ExtendedOp = (typeof extendedOpSchemas)[number]['Type']
export const handleExtendedOp = (
  project: Project,
  op: ExtendedOp,
  newId: () => string
): Project => {
  if (op.op === 'set_stabilization') {
    const strength =
      op.level === 'low'
        ? 0.25
        : op.level === 'medium'
          ? 0.5
          : op.level === 'high'
            ? 0.75
            : null
    return setClipStabilization(project, op.clipId, strength)
  }
  if (op.op === 'clip_to_overlay')
    return moveClipToOverlay(project, op.clipId, op.overlayId ?? newId())
  if (op.op === 'extract_audio')
    return extractClipAudio(project, op.clipId, op.audioId ?? newId())
  return duplicateText(project, op.textId, op.newTextId ?? newId())
}
