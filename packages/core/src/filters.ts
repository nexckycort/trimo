import type { FilterKind, Project } from './project.ts'

export const FILTER_KINDS: readonly FilterKind[] = [
  'mono',
  'sepia',
  'vivid',
  'warm',
  'cool',
  'fade',
]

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
      clip.id === clipId ? { ...clip, filter } : clip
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
      clip.filter === filter ? clip : { ...clip, filter }
    ),
  }
}
