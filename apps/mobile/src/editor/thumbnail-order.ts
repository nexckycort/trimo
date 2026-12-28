import type { Overlay, PlacedClip } from '@trimo/core'

export const nearestFirst = (
  clips: readonly PlacedClip[],
  overlays: readonly Overlay[],
  readPlayheadUs: () => number
) => {
  const last = { atUs: Number.NaN, distances: new Map<string, number>() }
  return (): ReadonlyMap<string, number> => {
    const atUs = readPlayheadUs()
    if (atUs === last.atUs) return last.distances
    last.atUs = atUs
    last.distances = assetDistances(clips, overlays, atUs)
    return last.distances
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
