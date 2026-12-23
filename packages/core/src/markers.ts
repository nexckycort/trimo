import type { AudioClip, Marker, Project } from './project.ts'

export const MARKER_MERGE_US = 50_000

export const addMarkers = (
  project: Project,
  markers: readonly Marker[]
): Project => {
  const added = markers
    .map((marker) => ({ ...marker, timeUs: Math.round(marker.timeUs) }))
    .filter(
      (marker, index, all) =>
        marker.timeUs >= 0 &&
        !project.markers.some((existing) =>
          isNear(existing.timeUs, marker.timeUs)
        ) &&
        !all
          .slice(0, index)
          .some((earlier) => isNear(earlier.timeUs, marker.timeUs))
    )
  if (added.length === 0) return project
  return {
    ...project,
    markers: added.reduce<readonly Marker[]>((sorted, marker) => {
      const after = sorted.findIndex(
        (existing) => existing.timeUs > marker.timeUs
      )
      const index = after === -1 ? sorted.length : after
      return sorted.slice(0, index).concat(marker, sorted.slice(index))
    }, project.markers),
  }
}

export const removeMarkerNear = (project: Project, timeUs: number): Project => {
  const markers = project.markers.filter(
    (marker) => !isNear(marker.timeUs, timeUs)
  )
  return markers.length === project.markers.length
    ? project
    : { ...project, markers }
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

const isNear = (a: number, b: number) => Math.abs(a - b) < MARKER_MERGE_US
