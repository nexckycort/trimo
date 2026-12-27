import { audioClipEndUs } from './audio.ts'
import type { LoudRegion } from './loud-regions.ts'
import type { LoudnessReading } from './loudness-meter.ts'
import {
  afterGain,
  loudnessGainDb,
  loudnessPlan,
  type LoudnessTarget,
} from './loudness.ts'
import { addMarkers, beatTimesOnTimeline } from './markers.ts'
import type { Project } from './project.ts'

export const MIX_RATE = 48_000
export const MIX_LIMIT_US = 30 * 60 * 1_000_000

export type MixCheck = LoudnessReading & {
  loudRegions: LoudRegion[]
}

export function estimateMix(measured: LoudnessReading, target: LoudnessTarget) {
  const plan = loudnessPlan(target)
  const gainDb = plan ? loudnessGainDb(measured, plan) : 0
  return {
    ...afterGain(measured, gainDb),
    gainDb,
    limitedByPeak:
      plan !== null &&
      measured.integratedLufs !== null &&
      plan.targetLufs - measured.integratedLufs - gainDb > 0.05,
  }
}

export const mixFormatters = (language: string) => {
  const numberOptions = { minimumFractionDigits: 1, maximumFractionDigits: 1 }
  const number = new Intl.NumberFormat(language, numberOptions)
  const signed = new Intl.NumberFormat(language, {
    ...numberOptions,
    signDisplay: 'exceptZero',
  })
  const level = (value: number | null, unit: string, sign = false) =>
    value === null ? '—' : `${(sign ? signed : number).format(value)} ${unit}`

  return { level, timecode }
}

const timecode = (us: number) => {
  const centiseconds = Math.floor(us / 10_000)
  const m = Math.floor(centiseconds / 6000)
  const s = Math.floor(centiseconds / 100) % 60
  const cs = centiseconds % 100
  return `${m}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`
}

export const audioClipToAnalyze = (project: Project, timeUs: number) =>
  project.audioClips.findLast(
    (clip) => timeUs >= clip.startUs && timeUs < audioClipEndUs(clip)
  ) ?? project.audioClips.at(0)

export const addBeatMarkers = (
  project: Project,
  clipId: string,
  beatsUs: readonly number[],
  makeId: () => string
) => {
  const clip = project.audioClips.find((candidate) => candidate.id === clipId)
  if (!clip) return project
  return addMarkers(
    project,
    beatTimesOnTimeline(clip, beatsUs).map((timeUs) => ({
      id: makeId(),
      timeUs,
    }))
  )
}
