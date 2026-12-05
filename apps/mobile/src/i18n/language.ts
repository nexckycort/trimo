import { type Language, LANGUAGES } from '@trimo/i18n'
import { File, Paths } from 'expo-file-system'

const languageFile = () => new File(Paths.document, 'language.txt')

export const savedLanguage = () => {
  const file = languageFile()
  if (!file.exists) return undefined
  const saved = file.textSync().trim()
  return LANGUAGES.find((language) => language === saved)
}

export const saveLanguage = (language: Language) =>
  languageFile().write(language)
