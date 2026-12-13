import { AgentError, type AgentExportSettings } from '@trimo/agent'
import {
  canExportAudioOnly,
  exportFrameRates,
  exportResolutions,
  exportVideoBitrate,
  preferredExportSettings,
  toEngineTimeline,
  type ExportCodec,
  type ExportPreference,
  type ExportSettings,
  type Project,
} from '@trimo/core'
import {
  sourceFrameRate,
  supportedAudio,
  supportsVideo,
} from './export-settings'

export const resolveExportSettings = async (
  project: Project,
  options: typeof AgentExportSettings.Type
): Promise<ExportSettings> => {
  if (!(await supportedAudio()))
    throw new AgentError(
      'unsupported_export',
      'This browser cannot encode audio'
    )
  const sourceFps = await sourceFrameRate(toEngineTimeline(project)).catch(
    () => 0
  )
  const preference: ExportPreference = {
    ...(options.resolution !== undefined && { shortSide: options.resolution }),
    ...(options.fps !== undefined && { fps: options.fps }),
    ...(options.codec && { codec: options.codec }),
    ...(options.quality && { quality: options.quality }),
  }
  const frameRates = exportFrameRates(project, sourceFps)
  if (options.fps !== undefined && !frameRates.includes(options.fps))
    throw new AgentError(
      'unsupported_export',
      `This project cannot export at ${options.fps} fps`,
      `Choose one of ${frameRates.join(', ')} fps`
    )
  const shortSides = exportResolutions(project).map(
    (resolution) => resolution.shortSide
  )
  if (
    options.resolution !== undefined &&
    !shortSides.includes(options.resolution)
  )
    throw new AgentError(
      'unsupported_export',
      `This project cannot export at ${options.resolution}p`,
      `Choose one of ${shortSides.join(', ')}`
    )
  if (options.audioOnly === true && !canExportAudioOnly(project))
    throw new AgentError(
      'unsupported_export',
      'This project cannot export audio only',
      'Audio-only export needs audio and no sped-up or reversed clips'
    )
  const settings = {
    ...preferredExportSettings(project, preference, frameRates),
    audioOnly: options.audioOnly === true,
  }
  if (settings.audioOnly) return settings
  const codec = await supportedCodec(settings, options.codec)
  return { ...settings, codec }
}

const supportedCodec = async (
  settings: ExportSettings,
  requested?: ExportCodec
): Promise<ExportCodec> => {
  const primary = requested ?? settings.codec
  if (await supportsSettings(settings, primary)) return primary
  const alternate = primary === 'h264' ? 'hevc' : 'h264'
  if (!requested && (await supportsSettings(settings, alternate)))
    return alternate
  throw new AgentError(
    'unsupported_export',
    `This browser cannot encode ${requested ?? 'video'} with the selected settings`
  )
}

const supportsSettings = (settings: ExportSettings, codec: ExportCodec) =>
  supportsVideo(
    codec,
    settings.resolution.width,
    settings.resolution.height,
    settings.fps,
    exportVideoBitrate({ ...settings, codec })
  )
