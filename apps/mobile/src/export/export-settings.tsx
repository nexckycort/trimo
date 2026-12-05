import {
  canExportAudioOnly,
  type ExportCodec,
  exportFrameRates,
  type ExportPreference,
  type ExportResolution,
  exportResolutions,
  type ExportSettings,
  preferredExportSettings,
  type Project,
  projectDurationUs,
} from '@trimo/core'
import { File, Paths } from 'expo-file-system'
import { createContext, type ReactNode, use, useState } from 'react'
import { useProject } from '@/editor/editor-store'
import {
  decodeExportPreference,
  encodeExportPreference,
  NO_PREFERENCE,
} from './export-preference'
import { useExportCapabilities } from './use-export-capabilities'

type ExportSettingsContextValue = {
  state: { project: Project; settings: ExportSettings; open: boolean }
  actions: {
    prefer: (patch: ExportPreference) => void
    setAudioOnly: (audioOnly: boolean) => void
    setOpen: (open: boolean) => void
  }
  meta: {
    resolutions: readonly ExportResolution[]
    frameRates: readonly number[]
    codecs: readonly ExportCodec[]
    canExportAudio: boolean
    canExport: boolean
  }
}

const ExportSettingsContext = createContext<ExportSettingsContextValue | null>(
  null
)

export function ExportSettingsProvider({ children }: { children: ReactNode }) {
  const project = useProject()
  const [preference, setPreference] = useState(savedPreference)
  const [audioOnly, setAudioOnly] = useState(false)
  const [open, setOpen] = useState(false)
  const capabilities = useExportCapabilities(
    project,
    open || preference.fps !== undefined || preference.codec === 'hevc'
  )
  const codecs: ExportCodec[] = capabilities.hevc ? ['h264', 'hevc'] : ['h264']
  const frameRates = exportFrameRates(project, capabilities.maxFrameRate)
  const canExportAudio = canExportAudioOnly(project)
  const preferred = preferredExportSettings(project, preference, frameRates)
  const settings = {
    ...preferred,
    codec: codecs.includes(preferred.codec) ? preferred.codec : 'h264',
    audioOnly: canExportAudio && audioOnly,
  }

  return (
    <ExportSettingsContext
      value={{
        state: { project, settings, open },
        actions: {
          prefer: (patch) => {
            const next = { ...preference, ...patch }
            setPreference(next)
            void preferenceFile().write(encodeExportPreference(next))
          },
          setAudioOnly,
          setOpen,
        },
        meta: {
          resolutions: exportResolutions(project),
          frameRates,
          codecs,
          canExportAudio,
          canExport: projectDurationUs(project) > 0,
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

const preferenceFile = () => new File(Paths.document, 'export-settings.json')

const savedPreference = () => {
  const file = preferenceFile()
  return file.exists ? decodeExportPreference(file.textSync()) : NO_PREFERENCE
}
