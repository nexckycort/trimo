import { createStore, useSelector } from '@tanstack/react-store'
import {
  decodeRecorderPreferences,
  encodeRecorderPreferences,
  type RecorderPreferences,
} from '@trimo/core'
import { readPreference, writePreference } from '@/settings/preferences-storage'

const PREFERENCE_KEY = 'trimo.recorder.v1'

const settingsStore = createStore(
  decodeRecorderPreferences(readPreference(PREFERENCE_KEY))
)

export const useRecorderSettings = () =>
  useSelector(settingsStore, (settings) => settings)

export const updateRecorderSettings = (
  change: (settings: RecorderPreferences) => RecorderPreferences
) => {
  settingsStore.setState(change)
  writePreference(
    PREFERENCE_KEY,
    encodeRecorderPreferences(settingsStore.state)
  )
}

export const updatePrompter = (
  change: Partial<RecorderPreferences['prompter']>
) =>
  updateRecorderSettings((settings) => ({
    ...settings,
    prompter: { ...settings.prompter, ...change },
  }))
