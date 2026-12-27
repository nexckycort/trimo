import { Schema } from 'effect'
import {
  type EngineTimeline,
  standaloneAudioEndUs,
  toEngineTimeline,
} from './engine.ts'
import {
  OUTRO_US,
  WATERMARK_EDGES,
  WATERMARK_SIDES,
  type WatermarkPlace,
} from './export-branding.ts'
import {
  DEFAULT_GIF,
  estimateGifBytes,
  GIF_FRAME_RATES,
  type GifSettings,
  gifSize,
} from './export-gif.ts'
import {
  containerOverheadBytes,
  MAX_SIZE_LIMIT_MEGABYTES,
  megabytesToBytes,
  MIN_SIZE_LIMIT_MEGABYTES,
  sizeBudget,
  wavBytes,
} from './export-size.ts'
import {
  LOUDNESS_TARGETS,
  type LoudnessPlan,
  type LoudnessTarget,
  loudnessPlan,
} from './loudness.ts'
import type { Project } from './project.ts'
import { SUBTITLE_FORMATS, type SubtitleFormat } from './subtitle-export.ts'
import { projectEndUs } from './timeline.ts'

export type ExportResolution = {
  label: string
  shortSide: number
  width: number
  height: number
  videoBitrate: number
}

export type ExportCodec = 'h264' | 'hevc'

type ExportQuality = 'smaller' | 'recommended' | 'higher'

export const EXPORT_QUALITIES: readonly ExportQuality[] = [
  'smaller',
  'recommended',
  'higher',
]

export type ExportFormat = 'video' | 'gif' | 'audio' | 'fcpxml'

export const EXPORT_FORMATS: readonly ExportFormat[] = [
  'video',
  'gif',
  'audio',
  'fcpxml',
]

type AudioContainer = 'm4a' | 'wav'

export type ExportSettings = {
  resolution: ExportResolution
  fps: number
  codec: ExportCodec
  quality: ExportQuality
  audioOnly: boolean
  format: Exclude<ExportFormat, 'audio'>
  audioContainer: AudioContainer
  loudness: LoudnessTarget
  sizeLimitBytes: number | null
  subtitles: readonly SubtitleFormat[]
  gif: GifSettings
  watermark: boolean
  watermarkPlace: WatermarkPlace
  outro: boolean
}

export type ExportOptions = {
  width: number
  height: number
  fps: number
  videoBitrate: number
  audioBitrate: number
  videoCodec: ExportCodec
  audioOnly: boolean
  audioContainer?: AudioContainer
  loudness?: LoudnessPlan | null
  gif?: boolean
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

type ExportResolutions = [ExportResolution, ...ExportResolution[]]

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
  format: 'video',
  audioContainer: 'm4a',
  loudness: 'off',
  sizeLimitBytes: null,
  subtitles: [],
  gif: DEFAULT_GIF,
  watermark: false,
  watermarkPlace: { side: 'right', edge: 'bottom' },
  outro: false,
})

export const ExportPreferenceSchema = Schema.Struct({
  shortSide: Schema.optionalKey(Schema.Finite),
  fps: Schema.optionalKey(Schema.Finite),
  codec: Schema.optionalKey(Schema.Literals(['h264', 'hevc'])),
  quality: Schema.optionalKey(Schema.Literals(EXPORT_QUALITIES)),
  format: Schema.optionalKey(Schema.Literals(EXPORT_FORMATS)),
  audioContainer: Schema.optionalKey(Schema.Literals(['m4a', 'wav'])),
  loudness: Schema.optionalKey(Schema.Literals(LOUDNESS_TARGETS)),
  sizeLimitMegabytes: Schema.optionalKey(Schema.NullOr(Schema.Finite)),
  subtitles: Schema.optionalKey(
    Schema.Array(Schema.Literals(SUBTITLE_FORMATS))
  ),
  gifWidth: Schema.optionalKey(Schema.Finite),
  gifFps: Schema.optionalKey(Schema.Finite),
  watermark: Schema.optionalKey(Schema.Boolean),
  watermarkSide: Schema.optionalKey(Schema.Literals(WATERMARK_SIDES)),
  watermarkEdge: Schema.optionalKey(Schema.Literals(WATERMARK_EDGES)),
  outro: Schema.optionalKey(Schema.Boolean),
})

export type ExportPreference = typeof ExportPreferenceSchema.Type

export const exportKind = (settings: ExportSettings): ExportFormat =>
  settings.audioOnly ? 'audio' : settings.format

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
    ...formatOf(project, preference.format),
    audioContainer: preference.audioContainer ?? defaults.audioContainer,
    loudness: preference.loudness ?? defaults.loudness,
    sizeLimitBytes:
      preference.sizeLimitMegabytes == null
        ? defaults.sizeLimitBytes
        : megabytesToBytes(
            Math.min(
              MAX_SIZE_LIMIT_MEGABYTES,
              Math.max(MIN_SIZE_LIMIT_MEGABYTES, preference.sizeLimitMegabytes)
            )
          ),
    subtitles: preference.subtitles ?? defaults.subtitles,
    gif: {
      width: preference.gifWidth ?? defaults.gif.width,
      fps:
        GIF_FRAME_RATES.find((fps) => fps === preference.gifFps) ??
        defaults.gif.fps,
    },
    watermark: preference.watermark ?? defaults.watermark,
    watermarkPlace: {
      side: preference.watermarkSide ?? defaults.watermarkPlace.side,
      edge: preference.watermarkEdge ?? defaults.watermarkPlace.edge,
    },
    outro: preference.outro ?? defaults.outro,
  }
}

const formatOf = (project: Project, requested: ExportFormat = 'video') =>
  requested === 'audio' && canExportAudioOnly(project)
    ? { format: 'video' as const, audioOnly: true }
    : {
        format: requested === 'audio' ? ('video' as const) : requested,
        audioOnly: false,
      }

const nominalVideoBitrate = (settings: ExportSettings) =>
  Math.round(
    settings.resolution.videoBitrate *
      QUALITY_FACTORS[settings.quality] *
      CODEC_FACTORS[settings.codec] *
      (settings.fps > 30 ? HIGH_FRAME_RATE_FACTOR : 1)
  )

export const exportSizeBudget = (
  settings: ExportSettings,
  durationUs: number
) => {
  const nominal = nominalVideoBitrate(settings)
  if (settings.sizeLimitBytes === null || durationUs <= 0)
    return { videoBitrate: nominal, audioBitrate: AUDIO_BITRATE, fits: true }
  const budget = sizeBudget({
    limitBytes: settings.sizeLimitBytes,
    durationUs,
    fps: settings.fps,
    audioBitrate: AUDIO_BITRATE,
  })
  return budget.videoBitrate < nominal
    ? budget
    : { ...budget, videoBitrate: nominal, fits: true }
}

export const exportVideoBitrate = (settings: ExportSettings, durationUs = 0) =>
  exportSizeBudget(settings, durationUs).videoBitrate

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
  stabilizationUris: Readonly<Record<string, string>> = {},
  rangeUs?: number
): ExportRequest => {
  const timeline = toEngineTimeline(project, {}, stabilizationUris, {
    allowAudioWithoutMain: settings.audioOnly,
  })
  const budget = exportSizeBudget(settings, rangeUs ?? timeline.durationUs)
  const plan = loudnessPlan(settings.loudness)
  const audio = {
    audioBitrate: budget.audioBitrate,
    ...(settings.audioOnly &&
      settings.audioContainer === 'wav' && { audioContainer: 'wav' as const }),
    ...(plan && { loudness: plan }),
  }
  if (settings.format === 'gif' && !settings.audioOnly) {
    const size = gifSize(project.canvas, settings.gif.width)
    return {
      timeline,
      options: {
        ...audio,
        ...size,
        fps: settings.gif.fps,
        videoBitrate: 1,
        videoCodec: 'h264',
        audioOnly: false,
        gif: true,
      },
    }
  }
  return {
    timeline,
    options: {
      ...audio,
      width: settings.resolution.width,
      height: settings.resolution.height,
      fps: settings.fps,
      videoBitrate: budget.videoBitrate,
      videoCodec: settings.codec,
      audioOnly: settings.audioOnly,
    },
  }
}

const FCPXML_BYTES_PER_ITEM = 1200
const FCPXML_BASE_BYTES = 2000

export const estimateExportBytes = (
  project: Project,
  settings: ExportSettings,
  rangeUs?: number
) => {
  const durationUs =
    (rangeUs ??
      (projectEndUs(project) ||
        (settings.audioOnly ? standaloneAudioEndUs(project) : 0))) +
    (settings.outro ? OUTRO_US : 0)
  const kind = exportKind(settings)
  if (kind === 'gif')
    return estimateGifBytes(project.canvas, settings.gif, durationUs)
  if (kind === 'fcpxml')
    return (
      FCPXML_BASE_BYTES +
      FCPXML_BYTES_PER_ITEM *
        (project.clips.length +
          project.audioClips.length +
          project.overlays.length +
          project.texts.length)
    )
  if (kind === 'audio' && settings.audioContainer === 'wav')
    return wavBytes(durationUs)
  const budget = exportSizeBudget(settings, durationUs)
  const bitrate =
    (kind === 'audio' ? 0 : budget.videoBitrate) + budget.audioBitrate
  return Math.round(
    (bitrate * durationUs) / 8 / 1_000_000 +
      (kind === 'video' && settings.sizeLimitBytes !== null
        ? containerOverheadBytes(durationUs, settings.fps)
        : 0)
  )
}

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
