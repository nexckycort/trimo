import { File, Paths } from 'expo-file-system'
import {
  decodeSettings,
  DEFAULT_SETTINGS,
  encodeSettings,
  type RecorderSettings,
} from './recorder-settings'

const settingsFile = () => new File(Paths.document, 'recorder-settings.json')

export const loadSettings = () => {
  const file = settingsFile()
  return file.exists ? decodeSettings(file.textSync()) : DEFAULT_SETTINGS
}

export const saveSettings = (settings: RecorderSettings) => {
  void settingsFile().write(encodeSettings(settings))
}
