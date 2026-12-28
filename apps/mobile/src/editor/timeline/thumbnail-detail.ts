import type { PlacedClip } from '@trimo/core'
import { clipSourceUs } from '../timing/timing-geometry'
import { clipBound, TRACK_HEIGHT } from './geometry'

const DETAIL_STEPS_US = [250_000, 500_000]
const MAX_DETAIL_THUMBS = 48

export type DetailRange = { assetId: string; startUs: number; count: number }

export const detailStepUs = (pxPerSecond: number) => {
  const tileUs = (TRACK_HEIGHT * 1_000_000) / pxPerSecond
  return DETAIL_STEPS_US.find((stepUs) => stepUs >= tileUs) ?? null
}

export const detailRanges = (
  clips: readonly PlacedClip[],
  viewUs: number,
  reachUs: number,
  stepUs: number
): DetailRange[] => {
  const spans = clips
    .slice(
      clipBound(clips, Math.floor(viewUs - reachUs) + 1, 'endUs'),
      clipBound(clips, viewUs + reachUs, 'startUs')
    )
    .map((clip) => {
      const ends = [
        clipSourceUs(
          clip,
          Math.max(viewUs - reachUs, clip.startUs) - clip.startUs
        ),
        clipSourceUs(
          clip,
          Math.min(viewUs + reachUs, clip.endUs) - clip.startUs
        ),
      ]
      return {
        assetId: clip.assetId,
        fromUs: Math.floor(Math.min(...ends) / stepUs) * stepUs,
        toUs: Math.ceil(Math.max(...ends) / stepUs) * stepUs,
      }
    })
  return [...new Set(spans.map((span) => span.assetId))].map((assetId) => {
    const own = spans.filter((span) => span.assetId === assetId)
    const fromUs = Math.max(0, Math.min(...own.map((span) => span.fromUs)))
    const toUs = Math.max(...own.map((span) => span.toUs))
    return {
      assetId,
      startUs: fromUs,
      count: Math.min(MAX_DETAIL_THUMBS, Math.max(1, (toUs - fromUs) / stepUs)),
    }
  })
}

export const loadDetailImages = async <T>(
  current: () => boolean,
  generate: () => Promise<string[]>,
  decode: (uris: string[]) => Promise<T[]>
): Promise<T[]> => {
  if (!current()) return []
  const uris = await generate()
  return current() ? decode(uris) : []
}
