import {
  duplicateText,
  extractClipAudio,
  moveClipToOverlay,
  setClipStabilization,
  STABILIZE_LEVELS,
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
  overlayId: Schema.optionalKey(Id),
})
export const ExtractAudio = Schema.Struct({
  op: Schema.Literal('extract_audio'),
  clipId: Id,
  audioId: Schema.optionalKey(Id),
})
export const DuplicateText = Schema.Struct({
  op: Schema.Literal('duplicate_text'),
  textId: Id,
  newTextId: Schema.optionalKey(Id),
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
    const strength = op.level === null ? null : STABILIZE_LEVELS[op.level]
    return setClipStabilization(project, op.clipId, strength)
  }
  if (op.op === 'clip_to_overlay') {
    const id = op.overlayId ?? newId()
    return idExists(project, id)
      ? project
      : moveClipToOverlay(project, op.clipId, id)
  }
  if (op.op === 'extract_audio') {
    const id = op.audioId ?? newId()
    return idExists(project, id)
      ? project
      : extractClipAudio(project, op.clipId, id)
  }
  return duplicateText(project, op.textId, op.newTextId ?? newId())
}

export const idExists = (project: Project, id: string) =>
  project.clips.some((item) => item.id === id) ||
  project.overlays.some((item) => item.id === id) ||
  project.texts.some((item) => item.id === id) ||
  project.audioClips.some((item) => item.id === id)
