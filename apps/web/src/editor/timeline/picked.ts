import type { Clip } from '@trimo/core'
import type { MarqueeBand } from './gesture'
import { TRACK_HEIGHT, TRACK_TOP } from './metrics'
import type { SelectionLane, Scene, TimelineSelection } from './scene'

export type Picked = { lane: SelectionLane; id: string }

export const picked = new Map<string, Picked>()
let clipboard: readonly Clip[] = []

const key = (lane: SelectionLane, id: string) => `${lane}:${id}`

export const prunePicked = (scene: Scene) => {
  const alive = (entry: Picked) =>
    entry.lane === 'clip'
      ? scene.clips.some((clip) => clip.id === entry.id)
      : scene.items.some(
          (item) => item.lane === entry.lane && item.id === entry.id
        )
  for (const [entry, item] of picked) if (!alive(item)) picked.delete(entry)
}

export const selectionTargets = (primary: TimelineSelection) => {
  const targets = new Map<string, Picked>()
  if (primary)
    targets.set(key(primary.lane, primary.id), {
      lane: primary.lane,
      id: primary.id,
    })
  picked.forEach((entry, entryKey) => targets.set(entryKey, entry))
  return [...targets.values()]
}

export const pick = (lane: SelectionLane, id: string) =>
  picked.set(key(lane, id), { lane, id })

export const togglePick = (lane: SelectionLane, id: string): boolean => {
  if (picked.delete(key(lane, id))) return false
  pick(lane, id)
  return true
}

export const clearPicked = () => picked.clear()

export const firstPicked = () => picked.values().next().value ?? null

export const applyMarquee = (scene: Scene, band: MarqueeBand, add: boolean) => {
  if (!add) picked.clear()
  const overlaps = (
    startUs: number,
    endUs: number,
    top: number,
    bottom: number
  ) =>
    startUs < band.endUs &&
    endUs > band.startUs &&
    top < band.bottom &&
    bottom > band.top
  scene.clips.forEach((clip) => {
    if (overlaps(clip.startUs, clip.endUs, TRACK_TOP, TRACK_TOP + TRACK_HEIGHT))
      pick('clip', clip.id)
  })
  scene.items.forEach((item) => {
    if (overlaps(item.startUs, item.endUs, item.top, item.top + item.height))
      pick(item.lane, item.id)
  })
}

export const copyClips = (scene: Scene, targets: readonly Picked[]) => {
  const wanted = new Set(
    targets
      .filter((target) => target.lane === 'clip')
      .map((target) => target.id)
  )
  clipboard = scene.project.clips.filter((clip) => wanted.has(clip.id))
  return clipboard.map((clip) => ({ lane: 'clip' as const, id: clip.id }))
}

export const pastedClips = () => ({
  clips: clipboard,
  newIds: clipboard.map(() => crypto.randomUUID()),
})

export const selectPastedClips = (newIds: readonly string[]) => {
  clearPicked()
  newIds.forEach((id) => pick('clip', id))
  return { lane: 'clip' as const, id: newIds.at(-1)! }
}

export const hasClipboard = () => clipboard.length > 0
