import { Option, Schema } from 'effect'
import { Asset, type Project } from './project.ts'
import { slotFit } from './template.ts'

export type Picks = readonly (Asset | undefined)[]

const SavedPicks = Schema.fromJsonString(Schema.Array(Schema.NullOr(Asset)))
const decodeSavedPicks = Schema.decodeUnknownOption(SavedPicks)

export const encodePicks = (picks: Picks) =>
  JSON.stringify(picks.map((pick) => pick ?? null))

export const decodePicks = (json: string): Picks =>
  Option.getOrElse(decodeSavedPicks(json), () => []).map(
    (pick) => pick ?? undefined
  )

export const pickFits = (project: Project, picks: Picks) =>
  project.clips.map((clip, index) => {
    const pick = picks[index]
    return pick ? slotFit(project, clip.id, pick) === 'fits' : true
  })

export const droppedPicks = (previous: Picks, next: Picks) =>
  previous.filter(
    (asset): asset is Asset =>
      asset !== undefined && !next.some((kept) => kept?.id === asset.id)
  )

export const formatSlotDuration = (durationUs: number) =>
  `${(durationUs / 1_000_000).toFixed(1)}s`
