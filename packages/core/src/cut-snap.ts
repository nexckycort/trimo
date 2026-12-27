import type { Project } from './project.ts'
import { layoutClips, trimClip, trimRangeUs } from './timeline.ts'

export const DEFAULT_CUT_SNAP_TOLERANCE_US = 200_000
const DRIFT_US = 2

type CutSnap = { clipId: string; fromUs: number; toUs: number }

export const planCutSnaps = (project: Project, toleranceUs: number) =>
  snapAll(project, toleranceUs).snaps

export const snapCutsToBeats = (
  project: Project,
  toleranceUs: number
): Project => snapAll(project, toleranceUs).project

const snapAll = (project: Project, toleranceUs: number) =>
  project.clips.slice(1).reduce<{ project: Project; snaps: CutSnap[] }>(
    (state, { id }) => {
      const next = snapCut(state.project, id, toleranceUs, state.snaps)
      return next
        ? { project: next.project, snaps: [...state.snaps, next.snap] }
        : state
    },
    { project, snaps: [] }
  )

const snapCut = (
  project: Project,
  clipId: string,
  toleranceUs: number,
  done: readonly CutSnap[]
) => {
  const placed = layoutClips(project.clips)
  const index = placed.findIndex((clip) => clip.id === clipId)
  const before = placed[index - 1]
  const after = placed[index]
  if (!before || !after || before.transitionUs > 0) return null
  const claimed = new Set(done.map((snap) => snap.toUs))
  const target = project.markers
    .filter((marker) => !claimed.has(marker.timeUs))
    .reduce<number | null>(
      (best, marker) =>
        best === null ||
        Math.abs(marker.timeUs - after.startUs) < Math.abs(best - after.startUs)
          ? marker.timeUs
          : best,
      null
    )
  if (target === null) return null
  const deltaUs = target - after.startUs
  if (deltaUs === 0 || Math.abs(deltaUs) > toleranceUs) return null
  const tail = trimRangeUs(before, project.assets[before.assetId], 'end')
  const head = trimRangeUs(after, project.assets[after.assetId], 'start')
  if (
    deltaUs < Math.max(tail.minUs, head.minUs) ||
    deltaUs > Math.min(tail.maxUs, head.maxUs)
  )
    return null
  const rolled = trimClip(
    trimClip(project, before.id, 'end', deltaUs),
    after.id,
    'start',
    deltaUs
  )
  const moved = layoutClips(rolled.clips)
  const cutUs = moved[index]!.startUs
  if (cutUs === after.startUs || Math.abs(cutUs - target) > DRIFT_US)
    return null
  const holds = placed.every(
    (clip, at) =>
      at === index - 1 ||
      at === index ||
      Math.abs((moved[at]?.startUs ?? NaN) - clip.startUs) <= DRIFT_US
  )
  if (!holds) return null
  return {
    project: rolled,
    snap: { clipId, fromUs: after.startUs, toUs: target },
  }
}
