import type { Marker, Project } from './project.ts'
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

const snapAll = (project: Project, toleranceUs: number) => {
  const clips = [...project.clips]
  const starts = [0]
  const beats = unclaimedBeats(project.markers)
  const snaps = project.clips.slice(1).flatMap((_, before): CutSnap[] => {
    const from = Math.max(0, before - 1)
    const around = { ...project, clips: clips.slice(from, before + 3) }
    const originUs = starts[from]!
    const next = snapCut(around, before - from, originUs, toleranceUs, beats)
    const rolled = next?.clips ?? around.clips
    starts[before] = originUs + layoutClips(rolled)[before - from]!.startUs
    if (!next) return []
    rolled.forEach((clip, at) => {
      clips[from + at] = clip
    })
    beats.claim(next.snap.toUs)
    return [next.snap]
  })
  return {
    project: snaps.length === 0 ? project : { ...project, clips },
    snaps,
  }
}

const unclaimedBeats = (markers: readonly Marker[]) => {
  const times = markers.map((marker) => marker.timeUs).sort((a, b) => a - b)
  const claimed = new Set<number>()
  const unclaimed = (from: number, step: 1 | -1) => {
    let at = from
    while (claimed.has(times[at]!)) at += step
    return times[at]
  }
  return {
    claim: (timeUs: number) => claimed.add(timeUs),
    nearest: (timeUs: number) => {
      let low = 0
      let high = times.length
      while (low < high) {
        const middle = (low + high) >>> 1
        if (times[middle]! < timeUs) low = middle + 1
        else high = middle
      }
      const earlier = unclaimed(low - 1, -1)
      const later = unclaimed(low, 1)
      if (earlier === undefined || later === undefined) return earlier ?? later
      if (timeUs - earlier === later - timeUs)
        return markers.find(
          (marker) => marker.timeUs === earlier || marker.timeUs === later
        )?.timeUs
      return timeUs - earlier < later - timeUs ? earlier : later
    },
  }
}

const snapCut = (
  project: Project,
  beforeIndex: number,
  originUs: number,
  toleranceUs: number,
  beats: ReturnType<typeof unclaimedBeats>
) => {
  const placed = layoutClips(project.clips)
  const index = beforeIndex + 1
  const before = placed[beforeIndex]
  const after = placed[index]
  if (!before || !after || before.transitionUs > 0) return null
  const fromUs = originUs + after.startUs
  const target = beats.nearest(fromUs)
  if (target === undefined) return null
  const deltaUs = target - fromUs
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
  const cutUs = originUs + moved[index]!.startUs
  if (cutUs === fromUs || Math.abs(cutUs - target) > DRIFT_US) return null
  const holds = placed.every(
    (clip, at) =>
      at === beforeIndex ||
      at === index ||
      Math.abs((moved[at]?.startUs ?? NaN) - clip.startUs) <= DRIFT_US
  )
  if (!holds) return null
  return {
    clips: rolled.clips,
    snap: { clipId: after.id, fromUs, toUs: target },
  }
}
