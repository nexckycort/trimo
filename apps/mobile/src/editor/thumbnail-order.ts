import type { Overlay, PlacedClip } from '@trimo/core'

export type ThumbnailPass = 'cover' | 'coarse' | 'full'

// With this few videos, strips loaded nearest first all land while the editor opens and freeze it.
const SMALL_PROJECT = 20
const UNPLACED = Number.MAX_SAFE_INTEGER

export const passKey = (assetId: string, pass: ThumbnailPass) =>
  `${pass}:${assetId}`

export const loadOrder = (
  assetIds: readonly string[],
  clips: readonly PlacedClip[],
  overlays: readonly Overlay[],
  readPlayheadUs: () => number
) => {
  const inTurn = assetIds.length <= SMALL_PROJECT
  const last = { atUs: Number.NaN, order: new Map<string, number>() }
  return (): ReadonlyMap<string, number> => {
    const atUs = readPlayheadUs()
    if (atUs === last.atUs) return last.order
    const distances = assetDistances(clips, overlays, atUs)
    last.atUs = atUs
    last.order = new Map(
      assetIds.flatMap((id, index) => {
        const away = distances.get(id) ?? UNPLACED
        return [
          [passKey(id, 'cover'), away],
          [passKey(id, 'coarse'), inTurn ? index : away],
          [passKey(id, 'full'), inTurn ? assetIds.length + index : away],
        ] as const
      })
    )
    return last.order
  }
}

export const assetDistances = (
  clips: readonly PlacedClip[],
  overlays: readonly Overlay[],
  atUs: number
) => {
  const distances = new Map<string, number>()
  const place = (assetId: string, startUs: number, endUs: number) => {
    const awayUs = Math.max(startUs - atUs, atUs - endUs, 0)
    if (awayUs < (distances.get(assetId) ?? Infinity))
      distances.set(assetId, awayUs)
  }
  clips.forEach((clip) => place(clip.assetId, clip.startUs, clip.endUs))
  overlays.forEach((overlay) =>
    place(overlay.assetId, overlay.startUs, overlay.startUs)
  )
  return distances
}
