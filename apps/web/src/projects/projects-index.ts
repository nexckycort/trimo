export const PROJECTS_DIR = 'projects'

import { type ProjectSummary, projectEndUs } from '@trimo/core'
import { Option, Schema } from 'effect'

const IndexEntry = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  durationUs: Schema.Number,
  clipCount: Schema.Number,
  updatedAt: Schema.Number,
  openedAt: Schema.Number,
  cover: Schema.NullOr(Schema.String),
  thumbnail: Schema.NullOr(Schema.String),
  thumbnailOf: Schema.NullOr(Schema.String),
})
export type IndexEntry = typeof IndexEntry.Type

const ProjectsIndex = Schema.Struct({
  version: Schema.Literal(1),
  projects: Schema.Array(IndexEntry),
})
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(ProjectsIndex))

export const decodeIndex = (json: string | null): readonly IndexEntry[] =>
  Option.match(decode(json), {
    onNone: () => [],
    onSome: (index) => index.projects,
  })

export const encodeIndex = (projects: readonly IndexEntry[]) =>
  JSON.stringify({ version: 1, projects })

export const indexEntry = (
  project: ProjectSummary,
  previous?: IndexEntry
): IndexEntry => ({
  id: project.id,
  name: project.name,
  durationUs: projectEndUs(project),
  clipCount: project.clips.length,
  updatedAt: project.updatedAt,
  openedAt: previous?.openedAt ?? project.updatedAt,
  cover: coverOf(project),
  thumbnail: project.clips.length ? (previous?.thumbnail ?? null) : null,
  thumbnailOf: project.clips.length ? (previous?.thumbnailOf ?? null) : null,
})

export const coverOf = (project: Pick<ProjectSummary, 'clips'>) => {
  const clip = project.clips[0]
  return clip ? `${clip.assetId}@${clip.inUs}` : null
}

export const needsThumbnail = (entry: IndexEntry) =>
  entry.cover !== null && entry.cover !== entry.thumbnailOf

export const byLastOpened = (projects: readonly IndexEntry[]) =>
  [...projects].sort(
    (a, b) => b.openedAt - a.openedAt || b.updatedAt - a.updatedAt
  )

export const upsert = (
  projects: readonly IndexEntry[],
  id: string,
  change: (entry: IndexEntry | undefined) => IndexEntry | null
) => {
  const current = projects.find((entry) => entry.id === id)
  const next = change(current)
  if (next === current) return projects
  const rest = projects.filter((entry) => entry.id !== id)
  return byLastOpened(next ? [...rest, next] : rest)
}

export const reconcile = (
  saved: readonly IndexEntry[],
  projectIds: readonly string[],
  summaries: readonly ProjectSummary[]
) => {
  const onDisk = new Set(projectIds)
  const summarized = new Set(summaries.map((summary) => summary.id))
  return byLastOpened([
    ...saved.filter(
      (entry) => onDisk.has(entry.id) && !summarized.has(entry.id)
    ),
    ...summaries.map((summary) =>
      indexEntry(
        summary,
        saved.find((entry) => entry.id === summary.id)
      )
    ),
  ])
}

export const staleIds = (
  saved: readonly IndexEntry[],
  files: readonly { id: string; lastModified: number }[],
  indexedAt: number
) => {
  const known = new Set(saved.map((entry) => entry.id))
  return files
    .filter((file) => !known.has(file.id) || file.lastModified > indexedAt)
    .map((file) => file.id)
}

export const projectIdOf = (fileName: string) =>
  /^([A-Za-z0-9_-]+)\.json$/.exec(fileName)?.[1] ?? null
