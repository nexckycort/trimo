import { DEFAULT_FILTER_INTENSITY } from './filters.ts'
import type { FilterKind, FilterSegment, Project } from './project.ts'
import { clamp, projectEndUs, type TrimEdge } from './timeline.ts'

export const FILTER_SEGMENT_DEFAULT_US = 3_000_000
export const MIN_FILTER_SEGMENT_US = 500_000

export const filterSegmentsOf = (project: Project) => project.filters ?? []

export const addFilterSegment = (
  project: Project,
  filterId: string,
  atUs: number,
  kind: FilterKind
): Project => {
  const durationUs = projectEndUs(project)
  if (durationUs < MIN_FILTER_SEGMENT_US) return project
  const startUs = clamp(Math.round(atUs), 0, durationUs - MIN_FILTER_SEGMENT_US)
  return {
    ...project,
    filters: [
      ...filterSegmentsOf(project),
      {
        id: filterId,
        startUs,
        endUs: Math.min(startUs + FILTER_SEGMENT_DEFAULT_US, durationUs),
        kind,
        intensity: DEFAULT_FILTER_INTENSITY,
      },
    ],
  }
}

export const canSplitFilterSegment = (filter: FilterSegment, atUs: number) =>
  atUs - filter.startUs >= MIN_FILTER_SEGMENT_US &&
  filter.endUs - atUs >= MIN_FILTER_SEGMENT_US

export const splitFilterSegment = (
  project: Project,
  filterId: string,
  atUs: number,
  newId: string
): Project => {
  const filters = filterSegmentsOf(project)
  const index = filters.findIndex((filter) => filter.id === filterId)
  const filter = filters[index]
  const cutUs = Math.round(atUs)
  if (!filter || !canSplitFilterSegment(filter, cutUs)) return project
  return {
    ...project,
    filters: [
      ...filters.slice(0, index),
      { ...filter, endUs: cutUs },
      { ...filter, id: newId, startUs: cutUs },
      ...filters.slice(index + 1),
    ],
  }
}

export const moveFilterSegment = (
  project: Project,
  filterId: string,
  startUs: number
): Project =>
  updateFilterSegment(project, filterId, (filter) => {
    const nextStartUs = Math.max(0, Math.round(startUs))
    return {
      ...filter,
      startUs: nextStartUs,
      endUs: nextStartUs + filter.endUs - filter.startUs,
    }
  })

export const filterSegmentTrimRangeUs = (
  filter: Pick<FilterSegment, 'startUs' | 'endUs'>,
  edge: TrimEdge
) =>
  edge === 'start'
    ? {
        minUs: -filter.startUs,
        maxUs: Math.max(
          0,
          filter.endUs - filter.startUs - MIN_FILTER_SEGMENT_US
        ),
      }
    : {
        minUs: MIN_FILTER_SEGMENT_US - (filter.endUs - filter.startUs),
        maxUs: Infinity,
      }

export const trimFilterSegment = (
  project: Project,
  filterId: string,
  edge: TrimEdge,
  deltaUs: number
): Project =>
  updateFilterSegment(project, filterId, (filter) => {
    const range = filterSegmentTrimRangeUs(filter, edge)
    const appliedUs = clamp(Math.round(deltaUs), range.minUs, range.maxUs)
    return edge === 'start'
      ? { ...filter, startUs: filter.startUs + appliedUs }
      : { ...filter, endUs: filter.endUs + appliedUs }
  })

export const setFilterSegmentKind = (
  project: Project,
  filterId: string,
  kind: FilterKind
): Project =>
  updateFilterSegment(project, filterId, (filter) => ({ ...filter, kind }))

export const setFilterSegmentIntensity = (
  project: Project,
  filterId: string,
  intensity: number
): Project =>
  updateFilterSegment(project, filterId, (filter) => ({
    ...filter,
    intensity: clamp(intensity, 0, 1),
  }))

export const deleteFilterSegment = (
  project: Project,
  filterId: string
): Project => {
  const filters = filterSegmentsOf(project)
  const next = filters.filter((filter) => filter.id !== filterId)
  if (next.length === filters.length) return project
  return { ...project, filters: next }
}

const FILTER_SEGMENT_FIELDS = ['startUs', 'endUs', 'kind', 'intensity'] as const

const updateFilterSegment = (
  project: Project,
  filterId: string,
  change: (filter: FilterSegment) => FilterSegment
): Project => {
  const filters = filterSegmentsOf(project)
  const target = filters.find((filter) => filter.id === filterId)
  if (!target) return project
  const next = change(target)
  if (FILTER_SEGMENT_FIELDS.every((field) => next[field] === target[field]))
    return project
  return {
    ...project,
    filters: filters.map((filter) => (filter === target ? next : filter)),
  }
}
