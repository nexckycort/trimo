import {
  afterGain,
  createLoudRegions,
  type EngineTimeline,
  loudnessGainDb,
  loudnessPlan,
  type LoudnessReading,
  type LoudnessTarget,
  type LoudRegion,
  type Project,
  toEngineTimeline,
} from '@trimo/core'
import type { LoudnessReading as NativeReading } from 'trimo-engine'

export const MIX_RATE = 48_000
export const MIX_LIMIT_US = 30 * 60 * 1_000_000

const HOP_FRAMES = MIX_RATE / 10

export type MixCheck = LoudnessReading & {
  loudRegions: LoudRegion[]
}

export const estimateMix = (
  measured: LoudnessReading,
  target: LoudnessTarget
) => {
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

export const toMixCheck = (reading: NativeReading): MixCheck => {
  const regions = createLoudRegions(MIX_RATE)
  reading.momentary.forEach((power, index) => {
    if (power > 0)
      regions.add(-0.691 + 10 * Math.log10(power), (index + 1) * HOP_FRAMES)
  })
  return {
    integratedLufs: reading.integratedLufs,
    loudnessRangeLu: reading.loudnessRangeLu,
    truePeakDbtp: reading.truePeakDbtp,
    loudRegions: regions.finish(),
  }
}

export const mixTimeline = (
  project: Project,
  stabilizationUris: Readonly<Record<string, string>>
) =>
  toEngineTimeline(project, {}, stabilizationUris, {
    allowAudioWithoutMain: true,
  })

export const hasAudibleSource = (timeline: EngineTimeline) =>
  timeline.segments.some(
    (segment) => segment.kind !== 'image' && segment.volume > 0
  ) ||
  timeline.audio.some((clip) => clip.volume > 0) ||
  timeline.overlays.some((clip) => clip.kind === 'video' && clip.volume > 0)

export const projectMixKey = (project: Project) => {
  const cached = keys.get(project)
  if (cached !== undefined) return cached
  const key = mixKey(mixTimeline(project, {}))
  keys.set(project, key)
  return key
}

const keys = new WeakMap<Project, string>()

export const mixKey = (timeline: EngineTimeline) =>
  JSON.stringify([
    timeline.durationUs,
    timeline.segments.flatMap((segment, index) =>
      segment.kind === 'image'
        ? []
        : [
            [
              segment.uri,
              segment.startUs,
              segment.inUs,
              segment.outUs,
              segment.volume,
              segment.speed,
              segment.fadeInUs,
              segment.fadeOutUs,
              timeline.segments[index - 1]?.transition?.durationUs,
              segment.transition?.durationUs,
              segment.noiseReduction,
              segment.enhanceVoice,
            ],
          ]
    ),
    timeline.audio.map((clip) => [
      clip.uri,
      clip.startUs,
      clip.inUs,
      clip.outUs,
      clip.volume,
      clip.speed,
      clip.fadeInUs,
      clip.fadeOutUs,
      clip.noiseReduction,
      clip.enhanceVoice,
      clip.duck,
    ]),
    timeline.overlays.flatMap((clip) =>
      clip.kind === 'video'
        ? [[clip.uri, clip.startUs, clip.inUs, clip.outUs, clip.volume]]
        : []
    ),
  ])
