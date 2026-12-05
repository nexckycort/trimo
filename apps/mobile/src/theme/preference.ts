import { File, Paths } from 'expo-file-system'
import { Appearance } from 'react-native'

export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const

export type ThemePreference = (typeof THEME_PREFERENCES)[number]

const preferenceFile = () => new File(Paths.document, 'theme.txt')

export const savedThemePreference = (): ThemePreference => {
  const file = preferenceFile()
  if (!file.exists) return 'system'
  const saved = file.textSync().trim()
  return (
    THEME_PREFERENCES.find((preference) => preference === saved) ?? 'system'
  )
}

export const applyThemePreference = (preference: ThemePreference) =>
  Appearance.setColorScheme(preference === 'system' ? 'auto' : preference)

export const saveThemePreference = async (preference: ThemePreference) => {
  await preferenceFile().write(preference)
  applyThemePreference(preference)
}
