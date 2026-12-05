import { File, Paths } from 'expo-file-system'

export const LANGUAGES = ['es', 'en'] as const

export type Language = (typeof LANGUAGES)[number]

export const LANGUAGE_NAMES = { es: 'Español', en: 'English' } as const

const languageFile = () => new File(Paths.document, 'language.txt')

export const savedLanguage = () => {
  const file = languageFile()
  if (!file.exists) return undefined
  const saved = file.textSync().trim()
  return LANGUAGES.find((language) => language === saved)
}

export const saveLanguage = (language: Language) =>
  languageFile().write(language)
