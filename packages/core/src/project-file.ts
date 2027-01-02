import { Option, Result, Schema, SchemaIssue } from 'effect'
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
  (raw) => ({
    ...raw,
    version: 3,
    audioClips: Array.isArray(raw.audioClips)
      ? withPackedTracks(raw.audioClips)
      : raw.audioClips,
    audioTracks: [],
  }),
  (raw) => ({ ...raw, version: 4 }),
  (raw) => ({ ...raw, version: 5 }),
  (raw) => ({ ...raw, version: 6 }),
  (raw) => ({ ...raw, version: 7 }),
]

const decodeAudioSpan = Schema.decodeUnknownOption(
  Schema.Struct({
    startUs: Schema.Number,
    inUs: Schema.Number,
    outUs: Schema.Number,
  })
)

const withPackedTracks = (clips: readonly unknown[]) => {
  const spans = clips.map((clip) =>
    Option.match(decodeAudioSpan(clip), {
      onNone: () => ({ startUs: 0, endUs: 0 }),
      onSome: (span) => ({
        startUs: span.startUs,
        endUs: span.startUs + span.outUs - span.inUs,
      }),
    })
  )
  const ends: number[] = []
  const tracks = spans.map(() => 0)
  spans
    .map((_, index) => index)
    .sort((a, b) => spans[a]!.startUs - spans[b]!.startUs || a - b)
    .forEach((index) => {
      const span = spans[index]!
      const free = ends.findIndex((endUs) => endUs <= span.startUs)
      const track =
        free >= 0
          ? free
          : ends.length < 3
            ? ends.length
            : ends.indexOf(Math.min(...ends))
      ends[track] = Math.max(ends[track] ?? 0, span.endUs)
      tracks[index] = track
    })
  return clips.map((clip, index) =>
    typeof clip === 'object' && clip !== null
      ? { ...clip, track: tracks[index] }
      : clip
  )
}

const VersionedJson = Schema.fromJsonString(
  Schema.Record(Schema.String, Schema.Unknown)
)
const decodeVersioned = Schema.decodeUnknownOption(VersionedJson)
const decodeCurrent = Schema.decodeUnknownOption(Project)

const Span = Schema.Struct({
  startUs: Schema.Number,
  inUs: Schema.Number,
  outUs: Schema.Number,
})

const AudioSpan = Schema.Struct({
  ...Span.fields,
  speed: Schema.optionalKey(Schema.Finite),
})

const ProjectSummary = Schema.Struct({
  id: Project.fields.id,
  name: Project.fields.name,
  updatedAt: Project.fields.updatedAt,
  assets: Project.fields.assets,
  clips: Project.fields.clips,
  canvas: Project.fields.canvas,
  audioClips: Schema.Array(AudioSpan),
  overlays: Schema.Array(Span),
  texts: Schema.Array(Schema.Struct({ endUs: Schema.Number })),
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
  const project = decodeRepaired(decodeCurrent, migrated.raw)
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
  const summary = decodeRepaired(decodeSummary, migrated.raw)
  if (Option.isNone(summary)) return { _tag: 'Corrupt' }
  return { _tag: 'Ok', summary: summary.value }
}

const decodeRepaired = <T>(
  decode: (raw: unknown) => Option.Option<T>,
  raw: unknown
) => Option.orElse(decode(raw), () => decode(withWholeTimes(raw)))

// iOS reported fractional durations and short texts could start before zero, so saved files carry both.
const withWholeTimes = (value: unknown, key = ''): unknown => {
  if (Array.isArray(value))
    return value.map((item) => withWholeTimes(item, key))
  if (typeof value === 'object' && value !== null)
    return Object.fromEntries(
      Object.entries(value).map(([name, item]) => [
        name,
        withWholeTimes(item, name),
      ])
    )
  if (typeof value !== 'number' || !key.endsWith('Us')) return value
  return key === 'startUs' ? Math.max(0, Math.round(value)) : Math.round(value)
}

const checkCurrent = Schema.decodeUnknownResult(Project)
const formatIssues = SchemaIssue.makeFormatterStandardSchemaV1()

const ID_KEYED = new Set(['assets', 'luts', 'fonts', 'voiceActivity'])

export const projectProblem = (json: string) => {
  const migrated = migrateProject(json)
  if (migrated._tag !== 'Ok') return 'unreadable JSON or version'
  const checked = checkCurrent(withWholeTimes(migrated.raw))
  if (Result.isSuccess(checked)) return null
  const issue = formatIssues(checked.failure.issue).issues[0]
  if (!issue) return 'unknown field'
  const keys = (issue.path ?? []).map((part) =>
    typeof part === 'object' ? part.key : part
  )
  const path = keys.map((key, index) => {
    const parent = keys[index - 1]
    const isId = typeof parent === 'string' && ID_KEYED.has(parent)
    return typeof key === 'string' && !isId ? key : '*'
  })
  return `${path.join('.')}: ${issue.message}`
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
  if (MIGRATIONS.length !== PROJECT_VERSION - 1)
    throw new Error(
      'Project migration count does not match the current version'
    )
  const raw = MIGRATIONS.slice(version - 1).reduce(
    (current, migrate, index) => {
      const next = migrate(current)
      if (next.version !== version + index + 1)
        throw new Error('Project migration did not advance by one version')
      return next
    },
    record
  )
  return { _tag: 'Ok', from: version, raw } as const
}

export const encodeProject = (project: Project) => JSON.stringify(project)
