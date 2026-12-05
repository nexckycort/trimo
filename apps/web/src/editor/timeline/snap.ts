import { nearestTargetUs } from '@trimo/core'
import type { LaneKind, Scene } from './scene'

export const snapTargets = (
  scene: Scene,
  playheadUs: number | null,
  dragged: { lane: LaneKind; id: string } | null
) => [
  0,
  ...(playheadUs === null ? [] : [Math.round(playheadUs)]),
  ...(dragged?.lane === 'clip'
    ? []
    : scene.clips.flatMap((clip) => [clip.startUs, clip.endUs])),
  ...scene.items.flatMap((item) =>
    item.id === dragged?.id ? [] : [item.startUs, item.endUs]
  ),
  ...scene.markersUs,
]

export const snapTimeUs = (
  timeUs: number,
  targetsUs: readonly number[],
  thresholdUs: number
) => nearestTargetUs(timeUs, targetsUs, thresholdUs) ?? timeUs
