import type { Asset, Project } from './project.ts'
import { slotFit } from './template.ts'

export type Picks = readonly (Asset | undefined)[]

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
