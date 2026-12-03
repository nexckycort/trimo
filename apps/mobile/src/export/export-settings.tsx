import {
  defaultExportSettings,
  type ExportCodec,
  exportFrameRates,
  type ExportResolution,
  exportResolutions,
  type ExportSettings,
  type Project,
  canExportAudioOnly,
} from '@trimo/core'
import { createContext, type ReactNode, use, useState } from 'react'
import { useExportCapabilities } from './use-export-capabilities'

type ExportSettingsContextValue = {
  state: { project: Project; settings: ExportSettings }
  actions: { update: (patch: Partial<ExportSettings>) => void }
  meta: {
    resolutions: readonly ExportResolution[]
    frameRates: readonly number[]
    codecs: readonly ExportCodec[]
    canExportAudio: boolean
  }
}

const ExportSettingsContext = createContext<ExportSettingsContextValue | null>(
  null
)

export function ExportSettingsProvider({
  project,
  children,
}: {
  project: Project
  children: ReactNode
}) {
  const capabilities = useExportCapabilities(project)
  const [chosen, setChosen] = useState(() => defaultExportSettings(project))
  const codecs: ExportCodec[] = capabilities.hevc ? ['h264', 'hevc'] : ['h264']
  const canExportAudio = canExportAudioOnly(project)
  const settings = {
    ...chosen,
    codec: codecs.includes(chosen.codec) ? chosen.codec : 'h264',
    audioOnly: canExportAudio && chosen.audioOnly,
  }

  return (
    <ExportSettingsContext
      value={{
        state: { project, settings },
        actions: {
          update: (patch) => setChosen((current) => ({ ...current, ...patch })),
        },
        meta: {
          resolutions: exportResolutions(project),
          frameRates: exportFrameRates(project, capabilities.maxFrameRate),
          codecs,
          canExportAudio,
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
