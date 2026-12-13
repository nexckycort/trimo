import { AgentError, type AgentExportOptions } from '@trimo/agent'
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
  options: typeof AgentExportOptions.Type
): Promise<ExportSettings> => {
  const wantsAudio = options.format === 'audio' || options.audioOnly === true
  const kind = wantsAudio ? 'audio' : (options.format ?? 'video')
  const needsEncoder =
    kind === 'video' ||
    (kind === 'audio' && (options.audioContainer ?? 'm4a') === 'm4a')
  if (needsEncoder && !(await supportedAudio()))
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
    format: kind,
    ...(options.audioContainer && { audioContainer: options.audioContainer }),
    ...(options.loudness && { loudness: options.loudness }),
    ...(options.maxSizeMb !== undefined && {
      sizeLimitMegabytes: options.maxSizeMb,
    }),
    ...(options.subtitles && {
      subtitles:
        options.subtitles === 'both'
          ? (['srt', 'vtt'] as const)
          : ([options.subtitles] as const),
    }),
    ...(options.gifWidth !== undefined && { gifWidth: options.gifWidth }),
    ...(options.gifFps !== undefined && { gifFps: options.gifFps }),
  }
  const frameRates = exportFrameRates(project, sourceFps)
  if (
    kind !== 'gif' &&
    options.fps !== undefined &&
    !frameRates.includes(options.fps)
  )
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
  if (wantsAudio && !canExportAudioOnly(project))
    throw new AgentError(
      'unsupported_export',
      'This project cannot export audio only',
      'Audio-only export needs audio and no sped-up or reversed clips'
    )
  const preferred = preferredExportSettings(project, preference, frameRates)
  const settings = {
    ...preferred,
    audioOnly: wantsAudio,
    sizeLimitBytes: kind === 'video' ? preferred.sizeLimitBytes : null,
  }
  if (kind !== 'video') return settings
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
