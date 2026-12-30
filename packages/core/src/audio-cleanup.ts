import {
  type AudioClip,
  type AudioDuck,
  type Clip,
  MAX_DUCK_ATTACK_US,
  MAX_DUCK_DB,
  MAX_DUCK_RELEASE_US,
  MIN_DUCK_ATTACK_US,
  MIN_DUCK_DB,
  MIN_DUCK_RELEASE_US,
  type Project,
  type VoiceActivity,
} from './project.ts'
import type { TimeRange } from './remove-ranges.ts'
import { silencesInSource, type MeasuredEnergy } from './silence-detection.ts'
import { audioClipDurationUs, clamp, layoutClips } from './timeline.ts'
import type { VoiceFilter } from './voice-filter.ts'

export const DEFAULT_DUCK: AudioDuck = {
  amountDb: 12,
  attackUs: 200_000,
  releaseUs: 600_000,
}

const VOICE_THRESHOLD_DBFS = -40
const VOICE_PAUSE_US = 400_000
const MIN_VOICE_US = 150_000

export type EngineDuck = AudioDuck & { ranges: TimeRange[] }

export const setVoiceFilter = (
  project: Project,
  scope: 'clip' | 'audio',
  id: string,
  voiceFilter: VoiceFilter | undefined
) =>
  scope === 'clip'
    ? patchClips(project, id, { voiceFilter })
    : patchAudio(project, id, { voiceFilter })

export const setClipNoiseReduction = (
  project: Project,
  clipId: string,
  amount: number
): Project =>
  patchClips(project, clipId, {
    noiseReduction: amountOf(amount),
  })

export const setClipEnhanceVoice = (
  project: Project,
  clipId: string,
  enabled: boolean
): Project =>
  patchClips(project, clipId, { enhanceVoice: enabled || undefined })

export const setAudioClipNoiseReduction = (
  project: Project,
  clipId: string,
  amount: number
): Project =>
  patchAudio(project, clipId, {
    noiseReduction: amountOf(amount),
  })

export const setAudioClipEnhanceVoice = (
  project: Project,
  clipId: string,
  enabled: boolean
): Project =>
  patchAudio(project, clipId, {
    enhanceVoice: enabled || undefined,
  })

export const setAudioClipVoice = (
  project: Project,
  clipId: string,
  enabled: boolean
): Project => patchAudio(project, clipId, { voice: enabled || undefined })

export const setAudioClipDuck = (
  project: Project,
  clipId: string,
  duck: Partial<AudioDuck> | null
): Project => {
  const clip = project.audioClips.find((item) => item.id === clipId)
  if (!clip) return project
  return patchAudio(project, clipId, {
    duck: duck
      ? fitDuck({ ...(clip.duck ?? DEFAULT_DUCK), ...duck })
      : undefined,
  })
}

const fitDuck = (duck: AudioDuck): AudioDuck => ({
  amountDb:
    Math.round(clamp(duck.amountDb, MIN_DUCK_DB, MAX_DUCK_DB) * 10) / 10,
  attackUs: Math.round(
    clamp(duck.attackUs, MIN_DUCK_ATTACK_US, MAX_DUCK_ATTACK_US)
  ),
  releaseUs: Math.round(
    clamp(duck.releaseUs, MIN_DUCK_RELEASE_US, MAX_DUCK_RELEASE_US)
  ),
})

export const setVoiceActivity = (
  project: Project,
  assetId: string,
  activity: VoiceActivity
): Project => ({
  ...project,
  voiceActivity: { ...project.voiceActivity, [assetId]: activity },
})

export const speechRanges = (measured: MeasuredEnergy): TimeRange[] => {
  const quiet = silencesInSource(measured, {
    thresholdDbfs: VOICE_THRESHOLD_DBFS,
    minDurationUs: VOICE_PAUSE_US,
  })
  const edges = [
    measured.fromUs,
    ...quiet.flatMap((range) => [range.startUs, range.endUs]),
    measured.toUs,
  ]
  return Array.from({ length: edges.length / 2 }, (_, index) => ({
    startUs: edges[2 * index]!,
    endUs: edges[2 * index + 1]!,
  })).filter((range) => range.endUs - range.startUs >= MIN_VOICE_US)
}

type VoiceSource = {
  id: string
  assetId: string
  startUs: number
  inUs: number
  outUs: number
  speed: number
  scope: 'main' | 'audio'
}

export const voiceSources = (project: Project): VoiceSource[] => [
  ...(project.mainTrackMuted
    ? []
    : layoutClips(project.clips)
        .filter(
          (clip) =>
            clip.volume > 0 &&
            clip.reversed === null &&
            project.assets[clip.assetId]?.kind === 'video'
        )
        .map((clip) => ({ ...clip, scope: 'main' as const }))),
  ...project.audioClips
    .filter(
      (clip) =>
        clip.voice === true &&
        clip.volume > 0 &&
        !project.audioTracks[clip.track]?.muted
    )
    .map((clip) => ({
      ...clip,
      speed: clip.speed ?? 1,
      scope: 'audio' as const,
    })),
]

export const voiceWindows = (project: Project) =>
  Array.from(
    voiceSources(project)
      .reduce((windows, source) => {
        const known = windows.get(source.assetId)
        return windows.set(source.assetId, {
          assetId: source.assetId,
          fromUs: Math.min(known?.fromUs ?? source.inUs, source.inUs),
          toUs: Math.max(known?.toUs ?? source.outUs, source.outUs),
        })
      }, new Map<string, { assetId: string; fromUs: number; toUs: number }>())
      .values()
  )

const hasDucking = (project: Project) =>
  project.audioClips.some((clip) => clip.duck !== undefined)

export const missingVoiceWindows = (project: Project) => {
  const known = missing.get(project)
  if (known) return known
  const windows = hasDucking(project)
    ? voiceWindows(project).filter((window) => {
        const stored = project.voiceActivity?.[window.assetId]
        return (
          !stored || stored.fromUs > window.fromUs || stored.toUs < window.toUs
        )
      })
    : NO_WINDOWS
  missing.set(project, windows)
  return windows
}

type VoiceWindow = { assetId: string; fromUs: number; toUs: number }

const NO_WINDOWS: readonly VoiceWindow[] = []

const missing = new WeakMap<Project, readonly VoiceWindow[]>()

export const voiceRangesOf = (
  project: Project,
  exceptId?: string
): readonly TimeRange[] => {
  if (
    exceptId !== undefined &&
    project.audioClips.some(
      (clip) => clip.id === exceptId && clip.voice === true
    )
  )
    return timelineRanges(
      project,
      voiceSources(project).filter(
        (source) => source.scope !== 'audio' || source.id !== exceptId
      )
    )
  const known = voiced.get(project)
  if (known) return known
  const ranges = timelineRanges(project, voiceSources(project))
  voiced.set(project, ranges)
  return ranges
}

const voiced = new WeakMap<Project, readonly TimeRange[]>()

const timelineRanges = (project: Project, sources: readonly VoiceSource[]) =>
  mergeRanges(
    sources.flatMap((source) => {
      const activity = project.voiceActivity?.[source.assetId]
      if (!activity) return []
      const fromUs = Math.max(activity.fromUs, source.inUs)
      const toUs = Math.min(activity.toUs, source.outUs)
      if (toUs <= fromUs) return []
      return overlappingRanges(speechOf(activity), fromUs, toUs).map(
        (range) => ({
          startUs:
            source.startUs +
            Math.round(
              (Math.max(range.startUs, fromUs) - source.inUs) / source.speed
            ),
          endUs:
            source.startUs +
            Math.round(
              (Math.min(range.endUs, toUs) - source.inUs) / source.speed
            ),
        })
      )
    }),
    0
  )

const speechOf = (activity: VoiceActivity) => {
  const known = speech.get(activity)
  if (known) return known
  const ranges = mergeRanges(
    activity.ranges.filter((range) => range.endUs > range.startUs),
    0
  )
  speech.set(activity, ranges)
  return ranges
}

const speech = new WeakMap<VoiceActivity, readonly TimeRange[]>()

const overlappingRanges = (
  ranges: readonly TimeRange[],
  fromUs: number,
  toUs: number
) =>
  ranges.slice(
    firstRange(ranges, (range) => range.endUs > fromUs, 0, ranges.length),
    firstRange(ranges, (range) => range.startUs >= toUs, 0, ranges.length)
  )

const firstRange = (
  ranges: readonly TimeRange[],
  matches: (range: TimeRange) => boolean,
  low: number,
  high: number
): number => {
  if (low >= high) return low
  const middle = (low + high) >> 1
  return matches(ranges[middle]!)
    ? firstRange(ranges, matches, low, middle)
    : firstRange(ranges, matches, middle + 1, high)
}

export const engineDuck = (
  project: Project,
  clip: AudioClip,
  outUs: number
): EngineDuck | null => {
  if (!clip.duck) return null
  const startUs = clip.startUs - clip.duck.releaseUs
  const endUs =
    clip.startUs + audioClipDurationUs({ ...clip, outUs }) + clip.duck.attackUs
  return {
    ...clip.duck,
    ranges: overlappingRanges(
      voiceRangesOf(project, clip.voice ? clip.id : undefined),
      startUs,
      endUs
    ),
  }
}

export const noiseReductionOf = (clip: Pick<Clip, 'noiseReduction'>) =>
  clip.noiseReduction ?? 0

export const enhanceVoiceOf = (clip: Pick<Clip, 'enhanceVoice'>) =>
  clip.enhanceVoice === true

export const mergeRanges = (
  ranges: readonly TimeRange[],
  gapUs: number
): TimeRange[] =>
  ranges
    .slice()
    .sort((a, b) => a.startUs - b.startUs)
    .reduce<TimeRange[]>((merged, range) => {
      const last = merged.at(-1)
      if (last && range.startUs - last.endUs <= gapUs) {
        last.endUs = Math.max(last.endUs, range.endUs)
        return merged
      }
      merged.push({ ...range })
      return merged
    }, [])

const amountOf = (amount: number) => {
  const value = Math.round(clamp(amount, 0, 1) * 100) / 100
  return value === 0 ? undefined : value
}

const patchList = <T extends { id: string }>(
  items: readonly T[],
  id: string,
  changes: Readonly<Record<string, unknown>>
): readonly T[] => {
  const target = items.find((item) => item.id === id)
  if (!target) return items
  const next: T & Record<string, unknown> = { ...target, ...changes }
  Object.keys(changes)
    .filter((key) => changes[key] === undefined)
    .forEach((key) => {
      delete next[key]
    })
  if (sameEntries(target, next)) return items
  return items.map((item) => (item === target ? next : item))
}

const patchClips = (
  project: Project,
  id: string,
  changes: Readonly<Record<string, unknown>>
): Project => {
  const clips = patchList(project.clips, id, changes)
  return clips === project.clips ? project : { ...project, clips }
}

const patchAudio = (
  project: Project,
  id: string,
  changes: Readonly<Record<string, unknown>>
): Project => {
  const audioClips = patchList(project.audioClips, id, changes)
  return audioClips === project.audioClips
    ? project
    : { ...project, audioClips }
}

const sameEntries = (
  a: Readonly<Record<string, unknown>>,
  b: Readonly<Record<string, unknown>>
) => {
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key]))
  )
}
