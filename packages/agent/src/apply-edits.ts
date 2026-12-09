import type { Asset, Project } from '@trimo/core'
import { Schema } from 'effect'
import { EditOp, handleEditOp, type EditOp as Operation } from './ops/index.ts'
import type { WireMediaRef } from './ops/parts.ts'

export type EditContext = {
  media: (ref: WireMediaRef) => Asset | undefined
  newId: () => string
}
export type EditOutcome =
  | {
      _tag: 'Applied'
      project: Project
      created: { index: number; kind: string; id: string }[]
      unchanged: number[]
    }
  | {
      _tag: 'Rejected'
      index: number
      code: 'not_found' | 'duplicate_id' | 'invalid'
      message: string
    }

export const applyEdits = (
  project: Project,
  ops: readonly Operation[],
  context: EditContext,
  strict = false
): EditOutcome => {
  let current = project
  const created: { index: number; kind: string; id: string }[] = []
  const unchanged: number[] = []
  for (const [index, op] of ops.entries()) {
    const validation = validate(current, op, context)
    if (validation) return { _tag: 'Rejected', index, ...validation }
    const next = handleEditOp(current, op, context)
    if (next === current) {
      if (strict)
        return {
          _tag: 'Rejected',
          index,
          code: 'invalid',
          message: 'Edit made no change',
        }
      unchanged.push(index)
    }
    if (op.op === 'add_clip' && next !== current) {
      const id = op.id ?? findNewClipId(current, next)
      created.push({ index, kind: 'clip', id })
    }
    if (op.op === 'split_clip' && next !== current) {
      const id = op.newClipId ?? findNewClipId(current, next)
      created.push({ index, kind: 'clip', id })
    }
    current = next
  }
  return { _tag: 'Applied', project: current, created, unchanged }
}

export const decodeEditOp = Schema.decodeUnknownResult(EditOp)

export const checkTargets = (project: Project, ops: readonly Operation[]) =>
  ops.flatMap((op, index) => {
    const target =
      op.op === 'move_clip' ||
      op.op === 'trim_clip' ||
      op.op === 'set_stabilization' ||
      op.op === 'clip_to_overlay' ||
      op.op === 'extract_audio'
        ? { lane: 'clips', id: op.clipId }
        : op.op === 'duplicate_text' ||
            op.op === 'update_text' ||
            op.op === 'style_text_range'
          ? { lane: 'texts', id: op.textId }
          : op.op === 'update_filter_segment'
            ? { lane: 'filters', id: op.filterId }
            : op.op === 'update_audio' || op.op === 'split_audio'
              ? { lane: 'audio', id: op.audioId }
              : op.op === 'update_overlay'
                ? { lane: 'overlays', id: op.overlayId }
                : op.op === 'set_keyframe' || op.op === 'remove_keyframe'
                  ? {
                      lane:
                        op.target.kind === 'text'
                          ? 'texts'
                          : op.target.kind === 'clip'
                            ? 'clips'
                            : 'overlays',
                      id: op.target.id,
                    }
                  : null
    if (!target) return []
    const found =
      target.lane === 'clips'
        ? project.clips.some((item) => item.id === target.id)
        : target.lane === 'texts'
          ? project.texts.some((item) => item.id === target.id)
          : target.lane === 'audio'
            ? project.audioClips.some((item) => item.id === target.id)
            : target.lane === 'overlays'
              ? project.overlays.some((item) => item.id === target.id)
              : (project.filters?.some((item) => item.id === target.id) ??
                false)
    return found
      ? []
      : [
          {
            index,
            code: 'not_found' as const,
            message: `${target.id} was not found`,
          },
        ]
  })

const validate = (project: Project, op: Operation, context: EditContext) => {
  const targetId =
    op.op === 'move_clip' || op.op === 'trim_clip' ? op.clipId : undefined
  if (targetId && !project.clips.some((clip) => clip.id === targetId))
    return {
      code: 'not_found' as const,
      message: `Clip ${targetId} was not found`,
    }
  if (op.op === 'add_clip') {
    const id = op.id
    if (id && allIds(project).has(id))
      return {
        code: 'duplicate_id' as const,
        message: `Id ${id} already exists`,
      }
    const asset = context.media(op.media)
    if (!asset)
      return {
        code: 'not_found' as const,
        message: 'Media reference was not found',
      }
    if (asset.kind === 'audio')
      return {
        code: 'invalid' as const,
        message: 'Audio cannot be added to the main track',
      }
  }
  if (
    op.op === 'split_clip' &&
    op.newClipId &&
    allIds(project).has(op.newClipId)
  )
    return {
      code: 'duplicate_id' as const,
      message: `Id ${op.newClipId} already exists`,
    }
  return undefined
}

const allIds = (project: Project) =>
  new Set([
    ...project.clips.map((clip) => clip.id),
    ...project.overlays.map((item) => item.id),
    ...project.texts.map((item) => item.id),
    ...project.audioClips.map((item) => item.id),
  ])
const findNewClipId = (before: Project, after: Project) =>
  after.clips.find(
    (clip) => !before.clips.some((candidate) => candidate.id === clip.id)
  )?.id ?? ''
