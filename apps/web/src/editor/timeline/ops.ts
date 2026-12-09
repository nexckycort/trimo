import {
  clipAtTime,
  type Clip,
  deleteAudioClip,
  deleteClip,
  deleteFilterSegment,
  deleteOverlay,
  deleteText,
  moveAudioClip,
  moveClip,
  moveFilterSegment,
  moveOverlay,
  moveText,
  type Project,
  setTransition,
  splitClip,
  trimAudioClip,
  trimClip,
  type TrimEdge,
  trimFilterSegment,
  trimOverlay,
  trimText,
} from '@trimo/core'
import type { ItemLane, LaneKind, SelectionLane } from './scene'

export type TimelineOp =
  | {
      type: 'trim'
      lane: LaneKind
      id: string
      edge: TrimEdge
      deltaUs: number
    }
  | {
      type: 'move'
      lane: ItemLane
      id: string
      startUs: number
      track: number
    }
  | { type: 'reorder'; id: string; toIndex: number }
  | { type: 'split'; atUs: number; newClipId: string }
  | { type: 'splitDelete'; side: TrimEdge; atUs: number; newClipId: string }
  | { type: 'delete'; lane: SelectionLane; id: string }
  | {
      type: 'deleteMany'
      targets: readonly { lane: SelectionLane; id: string }[]
    }
  | { type: 'duplicate'; clips: readonly Clip[]; newIds: readonly string[] }

export const applyTimelineOp = (project: Project, op: TimelineOp): Project => {
  if (op.type === 'reorder') return moveClip(project, op.id, op.toIndex)
  if (op.type === 'split') return splitClip(project, op.atUs, op.newClipId)
  if (op.type === 'splitDelete')
    return splitAndDelete(project, op.atUs, op.newClipId, op.side)
  if (op.type === 'trim')
    return TRIMS[op.lane](project, op.id, op.edge, op.deltaUs)
  if (op.type === 'move')
    return op.lane === 'audio'
      ? moveAudioClip(project, op.id, op.startUs, op.track)
      : MOVES[op.lane](project, op.id, op.startUs)
  if (op.type === 'deleteMany')
    return op.targets.reduce(
      (current, target) => DELETES[target.lane](current, target.id),
      project
    )
  if (op.type === 'duplicate')
    return duplicateClips(project, op.clips, op.newIds)
  return DELETES[op.lane](project, op.id)
}

const splitAndDelete = (
  project: Project,
  atUs: number,
  newClipId: string,
  side: TrimEdge
) => {
  const target = clipAtTime(project, atUs)
  const split = splitClip(project, atUs, newClipId)
  if (split === project || !target) return project
  return deleteClip(split, side === 'start' ? target.id : newClipId)
}

const duplicateClips = (
  project: Project,
  clips: readonly Clip[],
  newIds: readonly string[]
) => {
  if (clips.length === 0) return project
  return {
    ...project,
    clips: [
      ...project.clips,
      ...clips.map((clip, at) => ({
        ...clip,
        id: newIds[at]!,
        transition: null,
      })),
    ],
  }
}

const TRIMS = {
  clip: trimClip,
  overlay: trimOverlay,
  audio: trimAudioClip,
  filter: trimFilterSegment,
  text: trimText,
}

const MOVES = {
  overlay: moveOverlay,
  filter: moveFilterSegment,
  text: moveText,
}

const DELETES = {
  clip: deleteClip,
  overlay: deleteOverlay,
  audio: deleteAudioClip,
  filter: deleteFilterSegment,
  text: deleteText,
  transition: (project: Project, id: string) =>
    setTransition(project, id, null),
}
