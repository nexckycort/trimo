import type { Asset } from '@trimo/core'

export type Picks = readonly (Asset | undefined)[]

export const droppedPicks = (previous: Picks, next: Picks) =>
  previous.filter(
    (asset): asset is Asset =>
      asset !== undefined && !next.some((kept) => kept?.id === asset.id)
  )
