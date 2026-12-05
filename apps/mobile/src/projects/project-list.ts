import { type ProjectSummary, projectDurationUs } from '@trimo/core'

export const PROJECT_SORTS = ['recent', 'name', 'duration'] as const

export type ProjectSort = (typeof PROJECT_SORTS)[number]

export type ProjectRow = ReturnType<typeof toProjectRow>

export const toProjectRow = (project: ProjectSummary) => {
  const clip = project.clips[0]
  return {
    id: project.id,
    name: project.name,
    clipCount: project.clips.length,
    durationUs: projectDurationUs(project),
    updatedAt: project.updatedAt,
    coverUri: clip ? project.assets[clip.assetId]?.uri : undefined,
    coverTimeUs: clip?.inUs ?? 0,
  }
}

export const visibleProjects = (
  rows: ProjectRow[],
  query: string,
  sort: ProjectSort,
  collator: Intl.Collator
) => {
  const needle = searchKey(query.trim())
  const matches = needle
    ? // oxlint-disable-next-line react-doctor/js-set-map-lookups -- substring search on a string, not an array scan
      rows.filter((row) => searchKey(row.name).includes(needle))
    : rows
  return [...matches].sort(comparators[sort](collator))
}

const searchKey = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

const comparators = {
  recent: () => (a: ProjectRow, b: ProjectRow) => b.updatedAt - a.updatedAt,
  name: (collator: Intl.Collator) => (a: ProjectRow, b: ProjectRow) =>
    collator.compare(a.name, b.name),
  duration: () => (a: ProjectRow, b: ProjectRow) => b.durationUs - a.durationUs,
}
