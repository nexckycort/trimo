import { en, es, type Language, LANGUAGES } from '@trimo/i18n/web'
import { readPreference, writePreference } from '@/settings/preferences-storage'

const STORAGE_KEY = 'trimo.language'
const saved = readPreference(STORAGE_KEY)

export const language: Language =
  LANGUAGES.find((option) => option === saved) ??
  (navigator.language.startsWith('es') ? 'es' : 'en')

export const strings = language === 'es' ? es : en

export const saveLanguage = (next: Language) => {
  if (writePreference(STORAGE_KEY, next)) location.reload()
}
