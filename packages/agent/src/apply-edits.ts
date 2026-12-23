import {
  IMAGE_CLIP_US,
  MAX_SPEED,
  MIN_CLIP_US,
  MIN_SPEED,
  type Asset,
  type Project,
} from '@trimo/core'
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
  const targetError = checkTargets(project, ops)[0]
  if (targetError) return { _tag: 'Rejected', ...targetError }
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
    if (next !== current) created.push(...createdIds(current, next, index))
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
    lanes: Map<string, string>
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
                        ? {
                            id: op.id,
                            lane: op.kind === 'transition' ? 'clip' : op.kind,
                          }
                        : null
      const exists =
        !target ||
        target.id === '*' ||
        (state.ids.has(target.id) && state.lanes.get(target.id) === target.lane)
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
      if (exists && op.op === 'delete_item' && op.kind !== 'transition') {
        state.ids.delete(op.id)
        state.lanes.delete(op.id)
      }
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
                  : op.op === 'clip_to_overlay'
                    ? op.overlayId
                    : op.op === 'extract_audio'
                      ? op.audioId
                      : undefined
      if (newId && state.ids.has(newId))
        errors.push({
          index,
          code: 'duplicate_id',
          message: `Id ${newId} already exists`,
        })
      if (newId) {
        state.ids.add(newId)
        state.lanes.set(newId, createdLane(op))
      }
      return { ids: state.ids, lanes: state.lanes, errors }
    },
    {
      ids: initial,
      lanes: new Map([
        ...project.clips.map((item) => [item.id, 'clip'] as const),
        ...project.overlays.map((item) => [item.id, 'overlay'] as const),
        ...project.texts.map((item) => [item.id, 'text'] as const),
        ...project.audioClips.map((item) => [item.id, 'audio'] as const),
        ...(project.filters ?? []).map((item) => [item.id, 'filter'] as const),
      ]),
      errors: [],
    }
  ).errors
}

const validate = (
  project: Project,
  op: typeof EditOp.Type,
  context: EditContext
) => {
  const addedAsset =
    op.op === 'add_clip' || op.op === 'add_overlay' || op.op === 'add_audio'
      ? context.media(op.media)
      : undefined
  if (op.op === 'add_clip') {
    const id = op.id
    if (id && allIds(project).has(id))
      return {
        code: 'duplicate_id' as const,
        message: `Id ${id} already exists`,
      }
    if (!addedAsset)
      return {
        code: 'not_found' as const,
        message: 'Media reference was not found',
      }
    if (addedAsset.kind === 'audio')
      return {
        code: 'invalid' as const,
        message: 'Audio cannot be added to the main track',
      }
  }
  if (
    (op.op === 'update_clip' ||
      op.op === 'update_audio' ||
      op.op === 'update_overlay' ||
      op.op === 'add_clip' ||
      (op.op === 'add_overlay' && addedAsset !== undefined) ||
      op.op === 'add_audio') &&
    (op.inUs !== undefined || op.outUs !== undefined)
  ) {
    const item =
      op.op === 'update_clip'
        ? project.clips.find((c) => c.id === op.clipId)
        : op.op === 'update_audio'
          ? project.audioClips.find((c) => c.id === op.audioId)
          : op.op === 'update_overlay'
            ? project.overlays.find((c) => c.id === op.overlayId)
            : undefined
    const asset = item ? project.assets[item.assetId] : addedAsset
    const bounds =
      item &&
      ('reversed' in item
        ? item.reversed
        : 'cutout' in item
          ? item.cutout
          : undefined)
    const inUs = op.inUs ?? item?.inUs ?? 0
    const outUs =
      op.outUs ??
      item?.outUs ??
      (asset?.kind === 'image' ? IMAGE_CLIP_US : (asset?.durationUs ?? 0))
    const speed =
      op.op === 'update_clip' &&
      op.speed !== undefined &&
      asset?.kind === 'video'
        ? Math.round(Math.min(MAX_SPEED, Math.max(MIN_SPEED, op.speed)) * 100) /
          100
        : item && 'speed' in item
          ? (item.speed ?? 1)
          : 1
    if (
      inUs < (bounds?.inUs ?? 0) ||
      outUs >
        (bounds?.outUs ??
          (asset?.kind === 'image' ? Infinity : (asset?.durationUs ?? 0))) ||
      (outUs - inUs) / MIN_CLIP_US < speed
    )
      return { code: 'invalid' as const, message: 'Invalid source range' }
  }
  if (op.op === 'remove_silences') {
    const missing = op.clipIds?.find(
      (id) => !project.clips.some((clip) => clip.id === id)
    )
    if (missing)
      return {
        code: 'not_found' as const,
        message: `Clip ${missing} was not found`,
      }
    if (!project.assets[op.assetId])
      return {
        code: 'not_found' as const,
        message: `Asset ${op.assetId} was not found`,
      }
    if (op.silences.some((range) => range.endUs <= range.startUs))
      return {
        code: 'invalid' as const,
        message: 'Each silence needs endUs greater than startUs',
      }
  }
  const targetId =
    op.op === 'move_clip' || op.op === 'trim_clip' ? op.clipId : undefined
  if (targetId && !project.clips.some((clip) => clip.id === targetId))
    return {
      code: 'not_found' as const,
      message: `Clip ${targetId} was not found`,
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
const createdIds = (before: Project, after: Project, index: number) =>
  (
    [
      ['clip', after.clips, before.clips],
      ['overlay', after.overlays, before.overlays],
      ['text', after.texts, before.texts],
      ['audio', after.audioClips, before.audioClips],
      ['filter', after.filters ?? [], before.filters ?? []],
    ] as const
  ).flatMap(([kind, items, previous]) =>
    items
      .filter((item) => !previous.some((old) => old.id === item.id))
      .map((item) => ({ index, kind, id: item.id }))
  )

const createdLane = (op: typeof EditOp.Type) =>
  op.op === 'add_clip' || op.op === 'split_clip' || op.op === 'duplicate_clip'
    ? 'clip'
    : op.op === 'add_text' || op.op === 'duplicate_text'
      ? 'text'
      : op.op === 'add_audio' ||
          op.op === 'split_audio' ||
          op.op === 'extract_audio'
        ? 'audio'
        : op.op === 'add_overlay' || op.op === 'clip_to_overlay'
          ? 'overlay'
          : 'filter'
