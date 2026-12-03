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

type Migration = (raw: Record<string, unknown>) => Record<string, unknown>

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

export const decodeProject = (json: string): DecodedProject => {
  const raw = decodeVersioned(json)
  if (Option.isNone(raw)) return { _tag: 'Corrupt' }
  const version = raw.value.version
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1)
    return { _tag: 'Corrupt' }
  if (version > PROJECT_VERSION) return { _tag: 'FromNewerVersion', version }
  const migrated = MIGRATIONS.slice(version - 1).reduce(
    (current, migrate) => migrate(current),
    raw.value
  )
  const project = decodeCurrent(migrated)
  if (Option.isNone(project)) return { _tag: 'Corrupt' }
  return {
    _tag: 'Ok',
    project: project.value,
    migratedFrom: version === PROJECT_VERSION ? null : version,
  }
}

export const encodeProject = (project: Project) => JSON.stringify(project)
