import { Option, Schema } from 'effect'
import {
  CLIP_FRAMING,
  DEFAULT_BACKGROUND,
  Project,
  PROJECT_VERSION,
} from './project.ts'

export type DecodedProject =
  | { _tag: 'Ok'; project: Project; migratedFrom: number | null }
  | { _tag: 'Corrupt' }
  | { _tag: 'FromNewerVersion'; version: number }

type Migration = (
  raw: Readonly<Record<string, unknown>>
) => Readonly<Record<string, unknown>>

// Index n upgrades a version n+1 file to n+2; never edit a shipped entry.
const MIGRATIONS: readonly Migration[] = [
  (raw) => ({
    ...raw,
    version: 2,
    clips: Array.isArray(raw.clips)
      ? raw.clips.map((clip: unknown) =>
          typeof clip === 'object' && clip !== null
            ? {
                ...clip,
                volume: 1,
                filter: null,
                fadeInUs: 0,
                fadeOutUs: 0,
                speed: 1,
                reversed: null,
                ...CLIP_FRAMING,
              }
            : clip
        )
      : raw.clips,
    background: DEFAULT_BACKGROUND,
    texts: [],
    audioClips: [],
    overlays: [],
    markers: [],
  }),
]

const VersionedJson = Schema.fromJsonString(
  Schema.Record(Schema.String, Schema.Unknown)
)
const decodeVersioned = Schema.decodeUnknownOption(VersionedJson)
const decodeCurrent = Schema.decodeUnknownOption(Project)

const ProjectSummary = Schema.Struct({
  id: Project.fields.id,
  name: Project.fields.name,
  updatedAt: Project.fields.updatedAt,
  assets: Project.fields.assets,
  clips: Project.fields.clips,
})
export type ProjectSummary = typeof ProjectSummary.Type
const decodeSummary = Schema.decodeUnknownOption(ProjectSummary)

export type DecodedProjectSummary =
  | { _tag: 'Ok'; summary: ProjectSummary }
  | { _tag: 'Corrupt' }
  | { _tag: 'FromNewerVersion'; version: number }

export const decodeProject = (json: string): DecodedProject => {
  const raw = decodeVersioned(json)
  if (Option.isNone(raw)) return { _tag: 'Corrupt' }
  return decodeProjectRecord(raw.value)
}

export const decodeProjectRecord = (
  record: Readonly<Record<string, unknown>>
): DecodedProject => {
  const migrated = migrateRecord(record)
  if (migrated._tag !== 'Ok') return migrated
  const project = decodeCurrent(migrated.raw)
  if (Option.isNone(project)) return { _tag: 'Corrupt' }
  return {
    _tag: 'Ok',
    project: project.value,
    migratedFrom: migrated.from === PROJECT_VERSION ? null : migrated.from,
  }
}

export const decodeProjectSummary = (json: string): DecodedProjectSummary => {
  const migrated = migrateProject(json)
  if (migrated._tag !== 'Ok') return migrated
  const summary = decodeSummary(migrated.raw)
  if (Option.isNone(summary)) return { _tag: 'Corrupt' }
  return { _tag: 'Ok', summary: summary.value }
}

const migrateProject = (json: string) => {
  const raw = decodeVersioned(json)
  if (Option.isNone(raw)) return { _tag: 'Corrupt' } as const
  return migrateRecord(raw.value)
}

const migrateRecord = (record: Readonly<Record<string, unknown>>) => {
  const version = record.version
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1)
    return { _tag: 'Corrupt' } as const
  if (version > PROJECT_VERSION)
    return { _tag: 'FromNewerVersion', version } as const
  return {
    _tag: 'Ok',
    from: version,
    raw: MIGRATIONS.slice(version - 1).reduce(
      (current, migrate) => migrate(current),
      record
    ),
  } as const
}

export const encodeProject = (project: Project) => JSON.stringify(project)
