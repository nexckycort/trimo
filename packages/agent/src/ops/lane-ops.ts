import {
  addFilterSegment,
  addMarkers,
  clearMarkers,
  moveFilterSegment,
  setFilterSegmentIntensity,
  setFilterSegmentKind,
  trimFilterSegment,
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
  endUs: Schema.optionalKey(TimeUs),
  intensity: Schema.optionalKey(Schema.Number),
  id: Schema.optionalKey(Id),
})
export const UpdateFilterSegment = Schema.Struct({
  op: Schema.Literal('update_filter_segment'),
  filterId: Id,
  kind: Schema.optionalKey(FilterKind),
  intensity: Schema.optionalKey(Schema.Number),
  startUs: Schema.optionalKey(TimeUs),
  endUs: Schema.optionalKey(TimeUs),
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
  clear: Schema.optionalKey(Schema.Boolean),
  add: Schema.optionalKey(Schema.Array(TimeUs)),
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
  if (op.op === 'add_filter_segment') {
    const id = op.id ?? newId()
    const added = addFilterSegment(project, id, op.startUs, op.kind)
    const filter = added.filters?.find((item) => item.id === id)
    const ended =
      op.endUs !== undefined && filter
        ? trimFilterSegment(added, id, 'end', op.endUs - filter.endUs)
        : added
    return op.intensity === undefined || !filter
      ? ended
      : setFilterSegmentIntensity(ended, id, op.intensity)
  }
  if (op.op === 'update_filter_segment') {
    const moved =
      op.startUs === undefined
        ? project
        : moveFilterSegment(project, op.filterId, op.startUs)
    const typed =
      op.kind === undefined
        ? moved
        : setFilterSegmentKind(moved, op.filterId, op.kind)
    const target = project.filters?.find((item) => item.id === op.filterId)
    const ended =
      op.endUs === undefined || !target
        ? typed
        : trimFilterSegment(typed, op.filterId, 'end', op.endUs - target.endUs)
    return op.intensity === undefined
      ? ended
      : setFilterSegmentIntensity(ended, op.filterId, op.intensity)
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
