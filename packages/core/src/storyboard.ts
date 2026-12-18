import { Option, Schema } from 'effect'
import { addMarkers } from './markers.ts'
import type { Project } from './project.ts'
import { projectDurationUs } from './timeline.ts'

export const MAX_SHOTS = 200
export const MAX_SHOT_TITLE = 100
export const MAX_SHOT_NOTES = 800
export const SHOT_STATUSES = ['planned', 'filmed', 'inCut'] as const

const Shot = Schema.Struct({
  id: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(80)),
  title: Schema.String.check(
    Schema.isMinLength(1),
    Schema.isMaxLength(MAX_SHOT_TITLE)
  ),
  notes: Schema.String.check(Schema.isMaxLength(MAX_SHOT_NOTES)),
  status: Schema.Literals(SHOT_STATUSES),
  cueUs: Schema.NullOr(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
})

export type Shot = typeof Shot.Type
export type ShotDraft = Omit<Shot, 'id'>
export type ShotStatus = Shot['status']

const decode = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      version: Schema.Literal(1),
      shots: Schema.Array(Shot).check(Schema.isMaxLength(MAX_SHOTS)),
    })
  )
)

export const encodeStoryboard = (shots: readonly Shot[]) =>
  JSON.stringify({ version: 1, shots })

export const decodeStoryboard = (
  json: string | null
): { _tag: 'Ok'; shots: readonly Shot[] } | { _tag: 'Corrupt' } => {
  if (json === null) return { _tag: 'Ok', shots: [] }
  if (json.length > 650_000) return { _tag: 'Corrupt' }
  const plan = Option.getOrNull(decode(json))
  if (
    !plan ||
    new Set(plan.shots.map((shot) => shot.id)).size !== plan.shots.length
  )
    return { _tag: 'Corrupt' }
  return { _tag: 'Ok', shots: plan.shots }
}

export const moveShot = (
  shots: readonly Shot[],
  id: string,
  step: -1 | 1,
  filter: ShotStatus | 'all'
): readonly Shot[] => {
  const index = shots.findIndex((shot) => shot.id === id)
  const target = moveTarget(shots, index, step, filter)
  if (target === -1) return shots
  const ordered = shots.slice()
  const shot = ordered.splice(index, 1)[0]!
  ordered.splice(target, 0, shot)
  return ordered
}

export const canMoveShot = (
  shots: readonly Shot[],
  id: string,
  step: -1 | 1,
  filter: ShotStatus | 'all'
) =>
  moveTarget(
    shots,
    shots.findIndex((shot) => shot.id === id),
    step,
    filter
  ) !== -1

const moveTarget = (
  shots: readonly Shot[],
  index: number,
  step: -1 | 1,
  filter: ShotStatus | 'all'
) => {
  if (index < 0) return -1
  for (let i = index + step; i >= 0 && i < shots.length; i += step)
    if (filter === 'all' || shots[i]?.status === filter) return i
  return -1
}

export const cueInTimeline = (
  cueUs: number | null,
  durationUs: number
): cueUs is number => cueUs !== null && durationUs > 0 && cueUs <= durationUs

export const addStoryboardMarkers = (
  project: Project,
  shots: readonly Shot[],
  nextId: () => string
) => {
  const durationUs = projectDurationUs(project)
  return addMarkers(
    project,
    shots.flatMap((shot) =>
      cueInTimeline(shot.cueUs, durationUs)
        ? [{ id: nextId(), timeUs: shot.cueUs }]
        : []
    )
  )
}
