import { useFlag } from '@nexckycort/nexo/react'
import {
  canExportAudioOnly,
  enabledExportFormats,
  type ExportCodec,
  type ExportFormat,
  exportFrameRates,
  exportKind,
  type ExportPreference,
  type ExportResolution,
  exportResolutions,
  type ExportSettings,
  exportSizeBudget,
  gifMaxDurationUs,
  minimumSizeBytes,
  OUTRO_US,
  preferredExportSettings,
  type Project,
  projectDurationUs,
  projectEndUs,
  subtitleCues,
  withEnabledFormat,
} from '@trimo/core'
import { createContext, type ReactNode, use, useState } from 'react'
import { useProject } from '@/editor/editor-store'
import { parseMegabytes } from './size-choice'
import { useExportCapabilities } from './use-export-capabilities'
import { useExportPreference } from './use-export-preference'

type ExportSettingsContextValue = {
  state: {
    project: Project
    settings: ExportSettings
    kind: ExportFormat
    open: boolean
    customSize: string | null
  }
  actions: {
    prefer: (patch: ExportPreference) => void
    setCustomSize: (text: string | null) => void
    setOpen: (open: boolean) => void
  }
  meta: {
    formats: readonly ExportFormat[]
    resolutions: readonly ExportResolution[]
    frameRates: readonly number[]
    codecs: readonly ExportCodec[]
    canExportAudio: boolean
    canExport: boolean
    subtitlesAvailable: boolean
    sizeTooSmall: boolean
    invalidSize: boolean
    durationUs: number
    minimumSizeBytes: number
    gifTooLong: boolean
    gifLimitSeconds: number
  }
}

const ExportSettingsContext = createContext<ExportSettingsContextValue | null>(
  null
)

export function ExportSettingsProvider({ children }: { children: ReactNode }) {
  const project = useProject()
  const [preference, prefer] = useExportPreference()
  const [customSize, setCustomSize] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const capabilities = useExportCapabilities(
    project,
    open || preference.fps !== undefined || preference.codec === 'hevc'
  )
  const codecs: ExportCodec[] = capabilities.hevc ? ['h264', 'hevc'] : ['h264']
  const frameRates = exportFrameRates(project, capabilities.maxFrameRate)
  const formats = enabledExportFormats({
    gif: useFlag('export-gif'),
    audio: useFlag('export-audio'),
    fcpxml: useFlag('export-fcpxml'),
  })
  const preferred = preferredExportSettings(
    project,
    withEnabledFormat(preference, formats),
    frameRates
  )
  const kind = exportKind(preferred)
  const settings = settingsFor(kind, preferred, codecs)
  const durationUs = projectEndUs(project) + (settings.outro ? OUTRO_US : 0)
  const gifLimitUs = gifMaxDurationUs(project.canvas, settings.gif)
  const invalidSize =
    kind === 'video' &&
    customSize !== null &&
    parseMegabytes(customSize) === null
  const gifTooLong = kind === 'gif' && durationUs > gifLimitUs

  return (
    <ExportSettingsContext
      value={{
        state: { project, settings, kind, open, customSize },
        actions: {
          prefer,
          setOpen,
          setCustomSize,
        },
        meta: {
          formats,
          durationUs,
          invalidSize,
          resolutions: exportResolutions(project),
          frameRates,
          codecs,
          canExportAudio: canExportAudioOnly(project),
          canExport:
            projectDurationUs(project) > 0 && !gifTooLong && !invalidSize,
          subtitlesAvailable: subtitleCues(project).length > 0,
          sizeTooSmall:
            kind === 'video' && !exportSizeBudget(settings, durationUs).fits,
          minimumSizeBytes: minimumSizeBytes(durationUs, settings.fps),
          gifTooLong,
          gifLimitSeconds: Math.floor(gifLimitUs / 1_000_000),
        },
      }}
    >
      {children}
    </ExportSettingsContext>
  )
}

export function useExportSettings() {
  const context = use(ExportSettingsContext)
  if (!context)
    throw new Error(
      'Export options must be rendered inside ExportSettingsProvider'
    )
  return context
}

const settingsFor = (
  kind: ExportFormat,
  preferred: ExportSettings,
  codecs: readonly ExportCodec[]
): ExportSettings => {
  const hasSound = kind === 'video' || kind === 'audio'
  return {
    ...preferred,
    codec: codecs.includes(preferred.codec) ? preferred.codec : 'h264',
    loudness: hasSound ? preferred.loudness : 'off',
    subtitles: [],
    sizeLimitBytes: kind === 'video' ? preferred.sizeLimitBytes : null,
    watermark: kind === 'video' && preferred.watermark,
    outro: kind === 'video' && preferred.outro,
  }
}
