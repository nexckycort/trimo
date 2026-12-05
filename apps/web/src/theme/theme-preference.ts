import { createStore } from '@tanstack/react-store'

export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const

export type ThemePreference = (typeof THEME_PREFERENCES)[number]

const STORAGE_KEY = 'trimo.theme'

export const themePreference = createStore<ThemePreference>(
  THEME_PREFERENCES.find(
    (saved) => saved === localStorage.getItem(STORAGE_KEY)
  ) ?? 'system'
)

export const saveThemePreference = (preference: ThemePreference) => {
  localStorage.setItem(STORAGE_KEY, preference)
  themePreference.setState(() => preference)
}

export const followThemePreference = () => {
  const systemDark = matchMedia('(prefers-color-scheme: dark)')
  const apply = () => {
    const dark =
      themePreference.state === 'dark' ||
      (themePreference.state === 'system' && systemDark.matches)
    document.documentElement.classList.toggle('dark', dark)
    document.documentElement.classList.toggle('light', !dark)
  }
  apply()
  systemDark.addEventListener('change', apply)
  themePreference.subscribe(apply)
}
