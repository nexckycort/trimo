import {
  type EngineTimeline,
  standaloneAudioEndUs,
  toEngineTimeline,
} from './engine.ts'
import type { Project } from './project.ts'
import { projectEndUs } from './timeline.ts'

export type ExportResolution = {
  label: string
  shortSide: number
  width: number
  height: number
  videoBitrate: number
}

export type ExportCodec = 'h264' | 'hevc'

export type ExportQuality = 'smaller' | 'recommended' | 'higher'

export const EXPORT_QUALITIES: readonly ExportQuality[] = [
  'smaller',
  'recommended',
  'higher',
]

export type ExportSettings = {
  resolution: ExportResolution
  fps: number
  codec: ExportCodec
  quality: ExportQuality
  audioOnly: boolean
}

export type ExportOptions = {
  width: number
  height: number
  fps: number
  videoBitrate: number
  audioBitrate: number
  videoCodec: ExportCodec
  audioOnly: boolean
}

export type ExportRequest = {
  timeline: EngineTimeline
  options: ExportOptions
}

export const AUDIO_BITRATE = 128_000

const SMALLEST = { label: '480p', shortSide: 480, videoBitrate: 2_500_000 }

const PRESETS = [
  SMALLEST,
  { label: '720p', shortSide: 720, videoBitrate: 5_000_000 },
  { label: '1080p', shortSide: 1080, videoBitrate: 10_000_000 },
  { label: '4K', shortSide: 2160, videoBitrate: 35_000_000 },
]

const DEFAULT_SHORT_SIDE = 1080

export type ExportResolutions = [ExportResolution, ...ExportResolution[]]

export const exportResolutions = (project: Project): ExportResolutions => {
  const sourceShortSide = Math.max(
    0,
    ...project.clips.map((clip) => {
      const asset = project.assets[clip.assetId]
      return asset ? Math.min(asset.width, asset.height) : 0
    })
  )
  const limit = Math.max(
    DEFAULT_SHORT_SIDE,
    sourceShortSide || Math.min(project.canvas.width, project.canvas.height)
  )
  const [first = SMALLEST, ...rest] = PRESETS.filter(
    (preset) => preset.shortSide <= limit
  )
  const toResolution = (preset: typeof SMALLEST) => ({
    ...preset,
    ...sizeFor(project, preset.shortSide),
  })
  return [toResolution(first), ...rest.map(toResolution)]
}

export const defaultExportResolution = (resolutions: ExportResolutions) =>
  resolutions.findLast(
    (resolution) => resolution.shortSide <= DEFAULT_SHORT_SIDE
  ) ?? resolutions[0]

export const exportFrameRates = (project: Project, maxSourceFps: number) =>
  [
    ...new Set([
      24,
      30,
      ...(maxSourceFps >= HIGH_FRAME_RATE_SOURCE ? [60] : []),
      project.canvas.fps,
    ]),
  ].sort((a, b) => a - b)

export const resolutionHint = (shortSide: number) => {
  if (shortSide <= 480) return 'smallest'
  if (shortSide <= 720) return 'small'
  if (shortSide <= 1080) return 'sharp'
  return 'largest'
}

export const frameRateHint = (fps: number) => {
  if (fps <= 25) return 'film'
  if (fps <= 30) return 'standard'
  return 'smooth'
}

export const defaultExportSettings = (project: Project): ExportSettings => ({
  resolution: defaultExportResolution(exportResolutions(project)),
  fps: project.canvas.fps,
  codec: 'h264',
  quality: 'recommended',
  audioOnly: false,
})

export type ExportPreference = {
  readonly shortSide?: number
  readonly fps?: number
  readonly codec?: ExportCodec
  readonly quality?: ExportQuality
}

export const preferredExportSettings = (
  project: Project,
  preference: ExportPreference,
  frameRates: readonly number[]
): ExportSettings => {
  const defaults = defaultExportSettings(project)
  const resolutions = exportResolutions(project)
  const shortSide = preference.shortSide ?? defaults.resolution.shortSide
  return {
    ...defaults,
    resolution:
      resolutions.findLast((resolution) => resolution.shortSide <= shortSide) ??
      resolutions[0],
    fps: frameRates.find((fps) => fps === preference.fps) ?? defaults.fps,
    codec: preference.codec ?? defaults.codec,
    quality: preference.quality ?? defaults.quality,
  }
}

export const exportVideoBitrate = (settings: ExportSettings) =>
  Math.round(
    settings.resolution.videoBitrate *
      QUALITY_FACTORS[settings.quality] *
      CODEC_FACTORS[settings.codec] *
      (settings.fps > 30 ? HIGH_FRAME_RATE_FACTOR : 1)
  )

export const projectHasAudio = (project: Project) =>
  project.audioClips.length > 0 ||
  [...project.clips, ...project.overlays].some(
    (item) => project.assets[item.assetId]?.kind === 'video'
  )

export const canExportAudioOnly = (project: Project) =>
  projectHasAudio(project) &&
  project.clips.every((clip) => clip.speed === 1 && clip.reversed === null)

export const toExportRequest = (
  project: Project,
  settings: ExportSettings,
  stabilizationUris: Readonly<Record<string, string>> = {}
): ExportRequest => ({
  timeline: toEngineTimeline(project, {}, stabilizationUris, {
    allowAudioWithoutMain: settings.audioOnly,
  }),
  options: {
    width: settings.resolution.width,
    height: settings.resolution.height,
    fps: settings.fps,
    videoBitrate: exportVideoBitrate(settings),
    audioBitrate: AUDIO_BITRATE,
    videoCodec: settings.codec,
    audioOnly: settings.audioOnly,
  },
})

export const estimateExportBytes = (
  project: Project,
  settings: ExportSettings
) =>
  Math.round(
    (((settings.audioOnly ? 0 : exportVideoBitrate(settings)) + AUDIO_BITRATE) *
      (projectEndUs(project) ||
        (settings.audioOnly ? standaloneAudioEndUs(project) : 0))) /
      8 /
      1_000_000
  )

const HIGH_FRAME_RATE_SOURCE = 50

const HIGH_FRAME_RATE_FACTOR = 1.5

const QUALITY_FACTORS = { smaller: 0.6, recommended: 1, higher: 1.6 }

const CODEC_FACTORS = { h264: 1, hevc: 0.6 }

const sizeFor = (project: Project, shortSide: number) => {
  const canvas = project.canvas
  if (canvas.width <= canvas.height)
    return {
      width: shortSide,
      height: even((shortSide * canvas.height) / canvas.width),
    }
  return {
    width: even((shortSide * canvas.width) / canvas.height),
    height: shortSide,
  }
}

const even = (value: number) => Math.round(value / 2) * 2
