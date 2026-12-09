import type { Asset, Project } from '@trimo/core'
import { Schema } from 'effect'
import { EditOp, handleEditOp } from './ops/index.ts'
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
  ops: readonly (typeof EditOp.Type)[],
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

export const checkTargets = (
  project: Project,
  ops: readonly (typeof EditOp.Type)[]
) => {
  const initial = new Set([
    ...project.clips.map((item) => item.id),
    ...project.overlays.map((item) => item.id),
    ...project.texts.map((item) => item.id),
    ...project.audioClips.map((item) => item.id),
    ...(project.filters ?? []).map((item) => item.id),
  ])
  return ops.reduce<{
    ids: Set<string>
    errors: {
      index: number
      code: 'not_found' | 'duplicate_id'
      message: string
    }[]
  }>(
    (state, op, index) => {
      const target =
        op.op === 'move_clip' ||
        op.op === 'trim_clip' ||
        op.op === 'update_clip' ||
        op.op === 'duplicate_clip' ||
        op.op === 'set_stabilization' ||
        op.op === 'clip_to_overlay' ||
        op.op === 'extract_audio' ||
        op.op === 'set_clip_framing' ||
        op.op === 'set_clip_animation' ||
        op.op === 'set_clip_look' ||
        op.op === 'set_transition'
          ? { id: op.clipId, lane: 'clip' }
          : op.op === 'duplicate_text' ||
              op.op === 'update_text' ||
              op.op === 'style_text_range'
            ? { id: op.textId, lane: 'text' }
            : op.op === 'update_filter_segment'
              ? { id: op.filterId, lane: 'filter' }
              : op.op === 'update_audio' || op.op === 'split_audio'
                ? { id: op.audioId, lane: 'audio' }
                : op.op === 'update_overlay'
                  ? { id: op.overlayId, lane: 'overlay' }
                  : op.op === 'set_keyframe' || op.op === 'remove_keyframe'
                    ? { id: op.target.id, lane: op.target.kind }
                    : op.op === 'replace_media'
                      ? { id: op.target.id, lane: op.target.kind }
                      : op.op === 'delete_item'
                        ? { id: op.id, lane: op.kind }
                        : null
      const exists = !target || target.id === '*' || state.ids.has(target.id)
      const errors = exists
        ? state.errors
        : [
            ...state.errors,
            {
              index,
              code: 'not_found' as const,
              message: `${target.id} was not found`,
            },
          ]
      const newId =
        op.op === 'add_clip' ||
        op.op === 'add_text' ||
        op.op === 'add_audio' ||
        op.op === 'add_overlay' ||
        op.op === 'add_filter_segment'
          ? op.id
          : op.op === 'split_clip'
            ? op.newClipId
            : op.op === 'split_audio'
              ? op.newAudioId
              : op.op === 'duplicate_clip'
                ? op.newClipId
                : op.op === 'duplicate_text'
                  ? op.newTextId
                  : undefined
      if (newId && state.ids.has(newId))
        errors.push({
          index,
          code: 'duplicate_id',
          message: `Id ${newId} already exists`,
        })
      if (newId) state.ids.add(newId)
      return { ids: state.ids, errors }
    },
    { ids: initial, errors: [] }
  ).errors
}

const validate = (
  project: Project,
  op: typeof EditOp.Type,
  context: EditContext
) => {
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
