import type { AudioClip, Marker, Project } from './project.ts'

export const MARKER_MERGE_US = 50_000

export const addMarkers = (
  project: Project,
  markers: readonly Marker[]
): Project => {
  const taken = new Map<number, number[]>()
  const take = (timeUs: number) => {
    const times = taken.get(slot(timeUs))
    if (times) times.push(timeUs)
    else taken.set(slot(timeUs), [timeUs])
  }
  project.markers.forEach((marker) => take(marker.timeUs))
  const added = markers
    .flatMap((marker) => {
      const timeUs = Math.round(marker.timeUs)
      const crowded = [-1, 0, 1].some((offset) =>
        taken
          .get(slot(timeUs) + offset)
          ?.some((existing) => isNear(existing, timeUs))
      )
      if (!Number.isFinite(timeUs) || timeUs < 0 || crowded) return []
      take(timeUs)
      return [{ ...marker, timeUs }]
    })
    .sort((a, b) => a.timeUs - b.timeUs)
  if (added.length === 0) return project
  let at = 0
  const merged: Marker[] = []
  project.markers.forEach((existing) => {
    while (at < added.length && added[at]!.timeUs < existing.timeUs)
      merged.push(added[at++]!)
    merged.push(existing)
  })
  return { ...project, markers: merged.concat(added.slice(at)) }
}

export const clearMarkers = (project: Project): Project =>
  project.markers.length === 0 ? project : { ...project, markers: [] }

export const beatTimesOnTimeline = (
  clip: AudioClip,
  sourceTimesUs: readonly number[]
) =>
  sourceTimesUs
    .filter((timeUs) => timeUs >= clip.inUs && timeUs < clip.outUs)
    .map(
      (timeUs) =>
        clip.startUs + Math.round((timeUs - clip.inUs) / (clip.speed ?? 1))
    )

const slot = (timeUs: number) => Math.floor(timeUs / MARKER_MERGE_US)

const isNear = (a: number, b: number) => Math.abs(a - b) < MARKER_MERGE_US
