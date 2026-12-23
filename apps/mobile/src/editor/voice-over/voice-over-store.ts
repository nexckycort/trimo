import { create } from 'zustand'
import {
  DEFAULT_SETTINGS,
  type RecorderSettings,
} from '@/recorder/recorder-settings'
import { loadSettings, saveSettings } from '@/recorder/recorder-settings-file'

export type VoiceOverPhase =
  | 'starting'
  | 'denied'
  | 'ready'
  | 'countdown'
  | 'recording'
  | 'saving'
  | 'failed'

type VoiceOverState = {
  open: boolean
  phase: VoiceOverPhase
  settings: RecorderSettings
  scriptOpen: boolean
}

export const useVoiceOver = create<VoiceOverState>()(() => ({
  open: false,
  phase: 'starting',
  settings: DEFAULT_SETTINGS,
  scriptOpen: false,
}))

export const openVoiceOver = () =>
  useVoiceOver.setState({
    open: true,
    phase: 'starting',
    settings: loadSettings(),
    scriptOpen: false,
  })

export const closeVoiceOver = () =>
  useVoiceOver.setState({ open: false, scriptOpen: false })

export const setPhase = (phase: VoiceOverPhase) =>
  useVoiceOver.setState({ phase })

export const setScriptOpen = (scriptOpen: boolean) =>
  useVoiceOver.setState({ scriptOpen })

export const updatePrompter = (
  change: Partial<RecorderSettings['prompter']>
) => {
  const { settings } = useVoiceOver.getState()
  const next = { ...settings, prompter: { ...settings.prompter, ...change } }
  useVoiceOver.setState({ settings: next })
  saveSettings(next)
}

export const togglePrompter = () => {
  const { visible, script } = useVoiceOver.getState().settings.prompter
  updatePrompter({ visible: !visible })
  if (!visible && script.trim() === '') setScriptOpen(true)
}
