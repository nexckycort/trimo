import {
  addFilterSegment,
  addMarkers,
  clearMarkers,
  moveFilterSegment,
  setFilterSegmentIntensity,
  setFilterSegmentKind,
  setAudioTrackMuted,
  setMainTrackMuted,
  type Project,
  FilterKind,
} from '@trimo/core'
import { Schema } from 'effect'
import { Id, TimeUs } from './parts.ts'

export const AddFilterSegment = Schema.Struct({
  op: Schema.Literal('add_filter_segment'),
  kind: FilterKind,
  startUs: TimeUs,
  id: Schema.optional(Id),
})
export const UpdateFilterSegment = Schema.Struct({
  op: Schema.Literal('update_filter_segment'),
  filterId: Id,
  kind: Schema.optional(FilterKind),
  intensity: Schema.optional(Schema.Number),
  startUs: Schema.optional(TimeUs),
})
export const SetTrackMuted = Schema.Struct({
  op: Schema.Literal('set_track_muted'),
  track: Schema.Union([
    Schema.Literal('main'),
    Schema.Literal(0),
    Schema.Literal(1),
    Schema.Literal(2),
  ]),
  muted: Schema.Boolean,
})
export const SetMarkers = Schema.Struct({
  op: Schema.Literal('set_markers'),
  clear: Schema.optional(Schema.Boolean),
  add: Schema.optional(Schema.Array(TimeUs)),
})
export const laneOpSchemas = [
  AddFilterSegment,
  UpdateFilterSegment,
  SetTrackMuted,
  SetMarkers,
] as const
export type LaneOp = (typeof laneOpSchemas)[number]['Type']
export const handleLaneOp = (
  project: Project,
  op: LaneOp,
  newId: () => string
): Project => {
  if (op.op === 'add_filter_segment')
    return addFilterSegment(project, op.id ?? newId(), op.startUs, op.kind)
  if (op.op === 'update_filter_segment') {
    const moved =
      op.startUs === undefined
        ? project
        : moveFilterSegment(project, op.filterId, op.startUs)
    const typed =
      op.kind === undefined
        ? moved
        : setFilterSegmentKind(moved, op.filterId, op.kind)
    return op.intensity === undefined
      ? typed
      : setFilterSegmentIntensity(typed, op.filterId, op.intensity)
  }
  if (op.op === 'set_track_muted')
    return op.track === 'main'
      ? setMainTrackMuted(project, op.muted)
      : setAudioTrackMuted(project, op.track, op.muted)
  const cleared = op.clear ? clearMarkers(project) : project
  return op.add?.length
    ? addMarkers(
        cleared,
        op.add.map((timeUs) => ({ id: newId(), timeUs }))
      )
    : cleared
}
