import type { Clip, FilterKind, Project } from './project.ts'

export const FILTER_KINDS: readonly FilterKind[] = [
  'mono',
  'sepia',
  'vivid',
  'warm',
  'cool',
  'fade',
  'goldenNight',
  'highSaturation',
  'tealOrange',
  'lasVegas',
  'orangeGreen',
  'goodNight',
]

export const DEFAULT_FILTER_INTENSITY = 1

export const filterIntensityOf = (clip: Clip) =>
  clip.filterIntensity ?? DEFAULT_FILTER_INTENSITY

export const setClipFilter = (
  project: Project,
  clipId: string,
  filter: FilterKind | null
): Project => {
  const target = project.clips.find((clip) => clip.id === clipId)
  if (!target || target.filter === filter) return project
  return {
    ...project,
    clips: project.clips.map((clip) =>
      clip.id === clipId
        ? { ...clip, filter, filterIntensity: DEFAULT_FILTER_INTENSITY }
        : clip
    ),
  }
}

export const setClipFilterIntensity = (
  project: Project,
  clipId: string,
  intensity: number
): Project => {
  const next = Math.min(1, Math.max(0, intensity))
  const target = project.clips.find((clip) => clip.id === clipId)
  if (!target?.filter || filterIntensityOf(target) === next) return project
  return {
    ...project,
    clips: project.clips.map((clip) =>
      clip === target ? { ...clip, filterIntensity: next } : clip
    ),
  }
}

export const setFilterForAllClips = (
  project: Project,
  filter: FilterKind | null
): Project => {
  if (project.clips.every((clip) => clip.filter === filter)) return project
  return {
    ...project,
    clips: project.clips.map((clip) =>
      clip.filter === filter
        ? clip
        : { ...clip, filter, filterIntensity: DEFAULT_FILTER_INTENSITY }
    ),
  }
}
