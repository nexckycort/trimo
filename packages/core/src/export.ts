import { type EngineTimeline, toEngineTimeline } from './engine.ts'
import type { Project } from './project.ts'
import { projectDurationUs } from './timeline.ts'

export type ExportResolution = {
  label: string
  shortSide: number
  width: number
  height: number
  videoBitrate: number
}

export type ExportOptions = {
  width: number
  height: number
  fps: number
  videoBitrate: number
  audioBitrate: number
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
  const limit =
    sourceShortSide || Math.min(project.canvas.width, project.canvas.height)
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

export const toExportRequest = (
  project: Project,
  resolution: ExportResolution
): ExportRequest => ({
  timeline: toEngineTimeline(project),
  options: {
    width: resolution.width,
    height: resolution.height,
    fps: project.canvas.fps,
    videoBitrate: resolution.videoBitrate,
    audioBitrate: AUDIO_BITRATE,
  },
})

export const estimateExportBytes = (
  project: Project,
  resolution: ExportResolution
) =>
  Math.round(
    ((resolution.videoBitrate + AUDIO_BITRATE) * projectDurationUs(project)) /
      8 /
      1_000_000
  )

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
