import { useFlag } from '@nexckycort/nexo/react'
import {
  canExportAudioOnly,
  enabledExportFormats,
  estimateExportBytes,
  exportFrameRates,
  exportKind,
  exportResolutions,
  exportSizeBudget,
  exportVideoBitrate,
  type ExportSettings,
  gifMaxDurationUs,
  minimumSizeBytes,
  preferredExportSettings,
  projectEndUs,
  projectHasAudio,
  subtitleCues,
  toEngineTimeline,
  withEnabledFormat,
} from '@trimo/core'
import { useEffect, useState } from 'react'
import { useProject } from '@/editor/editor-store'
import { strings } from '@/i18n/strings'
import {
  CODECS,
  loadExportPreference,
  saveExportPreference,
  sourceFrameRate,
  supportedAudio,
  supportsVideo,
} from './export-settings'
import { formatBytes } from './format-bytes'
import { parseSizeLimit } from './size-limit'

const labels = strings.export

export function useExportSettings() {
  const project = useProject()
  const [preference, setPreference] = useState(initialPreference)
  const maxFps = useSourceFps(project)
  const audio = useAudioSupport()
  const rates = exportFrameRates(project, maxFps)
  const resolutions = exportResolutions(project)
  const formats = enabledExportFormats({
    gif: useFlag('export-gif'),
    audio: useFlag('export-audio'),
    fcpxml: useFlag('export-fcpxml'),
  })
  const preferred = preferredExportSettings(
    project,
    withEnabledFormat(preference, formats),
    rates
  )
  const canExportAudio = canExportAudioOnly(project)
  const kind = exportKind(preferred)
  const video = useVideoSupport(preferred, kind !== 'video')
  const codec = chosenCodec(video, preferred.codec)
  const subtitlesAvailable = subtitleCues(project).length > 0
  const settings: ExportSettings = {
    ...preferred,
    codec,
    subtitles: subtitlesAvailable ? preferred.subtitles : [],
    sizeLimitBytes: kind === 'video' ? preferred.sizeLimitBytes : null,
  }
  const [sizeText, setSizeText] = useState(
    String((preferred.sizeLimitBytes ?? 25_000_000) / 1_000_000)
  )
  const [custom, setCustom] = useState(
    preferred.sizeLimitBytes !== null && preferred.sizeLimitBytes !== 10_000_000
  )
  const customSize = custom ? sizeText : null
  const invalidSize =
    kind === 'video' &&
    customSize !== null &&
    parseSizeLimit(customSize) === null
  const durationUs = projectEndUs(project)
  const budget = exportSizeBudget(settings, durationUs)
  const gifLimitUs = gifMaxDurationUs(project.canvas, settings.gif)
  const gifTooLong = kind === 'gif' && durationUs > gifLimitUs
  const estimate = estimateExportBytes(project, settings)
  const support = encoderSupport(settings, kind, audio, video?.[codec])

  const prefer = (patch: typeof preference) => {
    const next = { ...preference, ...patch }
    setPreference(next)
    saveExportPreference(next)
  }
  return {
    audio,
    audioHint: audioOnlyHint(project, canExportAudio),
    canExportAudio,
    estimate: formatBytes(estimate),
    formats,
    gifLimitSeconds: Math.floor(gifLimitUs / 1_000_000),
    gifTooLong,
    kind,
    minimumSize: formatBytes(minimumSizeBytes(durationUs, settings.fps)),
    prefer,
    rates,
    customSize,
    invalidSize,
    selectSize: (choice: 'none' | 'under10' | 'custom') => {
      setCustom(choice === 'custom')
      if (choice !== 'custom')
        return prefer({ sizeLimitMegabytes: choice === 'under10' ? 10 : null })
      const value = parseSizeLimit(sizeText)
      if (value !== null) prefer({ sizeLimitMegabytes: value })
    },
    setSize: (text: string) => {
      setSizeText(text)
      const value = parseSizeLimit(text)
      if (value !== null) prefer({ sizeLimitMegabytes: value })
    },
    ready: support.ready && !gifTooLong && !invalidSize,
    resolutions,
    settings,
    sizeTooSmall: kind === 'video' && !budget.fits,
    subtitlesAvailable,
    unsupported: support.unsupported,
    video,
  }
}

const initialPreference = () => {
  const saved = loadExportPreference()
  return saved.format || !saved.audioOnly
    ? saved
    : { ...saved, format: 'audio' as const }
}

const chosenCodec = (
  video: { h264: boolean; hevc: boolean } | undefined,
  preferred: ExportSettings['codec']
) =>
  video?.[preferred] === false
    ? (CODECS.find((option) => video[option]) ?? preferred)
    : preferred

const encoderSupport = (
  settings: ExportSettings,
  kind: ReturnType<typeof exportKind>,
  audio: Awaited<ReturnType<typeof supportedAudio>> | undefined,
  video: boolean | undefined
) => {
  const needsAudio =
    kind === 'video' || (kind === 'audio' && settings.audioContainer === 'm4a')
  return {
    ready:
      (!needsAudio || Boolean(audio)) && (kind !== 'video' || Boolean(video)),
    unsupported:
      (needsAudio && audio === null) || (kind === 'video' && video === false),
  }
}

const audioOnlyHint = (
  project: ReturnType<typeof useProject>,
  canExportAudio: boolean
) => {
  if (canExportAudio) return labels.formatHints.audio
  return projectHasAudio(project)
    ? labels.audioOnlyNeedsNormalSpeed
    : labels.audioOnlyNoAudio
}

function useSourceFps(project: ReturnType<typeof useProject>) {
  const [maxFps, setMaxFps] = useState(0)
  useEffect(() => {
    let current = true
    void sourceFrameRate(toEngineTimeline(project))
      .catch(() => 0)
      .then((rate) => {
        if (current) setMaxFps(rate)
      })
    return () => {
      current = false
    }
  }, [project])
  return maxFps
}

function useAudioSupport() {
  const [audio, setAudio] =
    useState<Awaited<ReturnType<typeof supportedAudio>>>()
  useEffect(() => {
    void supportedAudio().then(setAudio)
  }, [])
  return audio
}

function useVideoSupport(settings: ExportSettings, skip: boolean) {
  const project = useProject()
  const width = settings.resolution.width
  const height = settings.resolution.height
  const fps = settings.fps
  const durationUs = projectEndUs(project)
  const h264 = exportVideoBitrate({ ...settings, codec: 'h264' }, durationUs)
  const hevc = exportVideoBitrate({ ...settings, codec: 'hevc' }, durationUs)
  const key = `${width}:${height}:${fps}:${h264}:${hevc}`
  const [checked, setChecked] = useState<{
    key: string
    h264: boolean
    hevc: boolean
  }>()
  useEffect(() => {
    if (skip) return undefined
    let current = true
    void Promise.all([
      supportsVideo('h264', width, height, fps, h264),
      supportsVideo('hevc', width, height, fps, hevc),
    ]).then(([h264Supported, hevcSupported]) => {
      if (current) setChecked({ key, h264: h264Supported, hevc: hevcSupported })
    })
    return () => {
      current = false
    }
  }, [skip, width, height, fps, h264, hevc, key])
  return checked?.key === key ? checked : undefined
}
