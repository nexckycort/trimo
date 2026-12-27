import type { AudioClip, Marker, Project } from './project.ts'

export const MARKER_MERGE_US = 50_000

export const addMarkers = (
  project: Project,
  markers: readonly Marker[]
): Project => {
  const sorted = [...project.markers]
  markers.forEach((marker) => {
    const timeUs = Math.round(marker.timeUs)
    if (
      !Number.isFinite(timeUs) ||
      timeUs < 0 ||
      sorted.some((existing) => isNear(existing.timeUs, timeUs))
    )
      return
    const after = sorted.findIndex((existing) => existing.timeUs > timeUs)
    sorted.splice(after < 0 ? sorted.length : after, 0, { ...marker, timeUs })
  })
  return sorted.length === project.markers.length
    ? project
    : { ...project, markers: sorted }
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
