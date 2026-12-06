import type { TrimEdge } from '@trimo/core'
import { cutAt } from './cut-geometry'
import {
  CLIP_GAP,
  HANDLE_WIDTH,
  RULER_HEIGHT,
  TRACK_HEIGHT,
  TRACK_TOP,
} from './metrics'
import type { LaneKind, Scene } from './scene'
import { usToX, type View } from './view'

export type Zone = TrimEdge | 'body'

export type Hit =
  | { kind: 'ruler' }
  | { kind: 'item'; lane: LaneKind; id: string; index: number; zone: Zone }
  | { kind: 'cut'; id: string; index: number }
  | { kind: 'empty' }

const RULER: Hit = { kind: 'ruler' }
const EMPTY: Hit = { kind: 'empty' }

export const zoneAt = (x: number, left: number, right: number): Zone | null => {
  if (x < left || x > right) return null
  const edgePx = Math.min(HANDLE_WIDTH, (right - left) / 3)
  if (x <= left + edgePx) return 'start'
  if (x >= right - edgePx) return 'end'
  return 'body'
}

export const hitTest = (
  scene: Scene,
  view: View,
  scrollY: number,
  x: number,
  y: number,
  selectedClipIndex = -1
): Hit => {
  if (y < RULER_HEIGHT) return RULER
  const contentY = y + scrollY
  if (contentY >= TRACK_TOP && contentY <= TRACK_TOP + TRACK_HEIGHT) {
    const cut = cutAt(scene.clips, view, x, contentY, selectedClipIndex)
    if (cut >= 0) return { kind: 'cut', id: scene.clips[cut]!.id, index: cut }
    const zones = scene.clips.map((clip) =>
      zoneAt(x, usToX(clip.startUs, view), usToX(clip.endUs, view) - CLIP_GAP)
    )
    const edge = zones.findLastIndex((zone) => zone !== null && zone !== 'body')
    const index =
      edge >= 0 ? edge : zones.findLastIndex((zone) => zone !== null)
    const clip = scene.clips[index]
    const zone = zones[index]
    return clip && zone
      ? { kind: 'item', lane: 'clip', id: clip.id, index, zone }
      : EMPTY
  }
  const item = scene.items.findLast(
    (candidate) =>
      contentY >= candidate.top &&
      contentY <= candidate.top + candidate.height &&
      zoneAt(
        x,
        usToX(candidate.startUs, view),
        usToX(candidate.endUs, view)
      ) !== null
  )
  const zone =
    item && zoneAt(x, usToX(item.startUs, view), usToX(item.endUs, view))
  return item && zone
    ? { kind: 'item', lane: item.lane, id: item.id, index: item.index, zone }
    : EMPTY
}
