import { en, es, type Language, LANGUAGES } from '@trimo/i18n'

const STORAGE_KEY = 'trimo.language'

export const language: Language =
  LANGUAGES.find((saved) => saved === localStorage.getItem(STORAGE_KEY)) ??
  (navigator.language.startsWith('es') ? 'es' : 'en')

export const strings = language === 'es' ? es : en

export const saveLanguage = (next: Language) => {
  localStorage.setItem(STORAGE_KEY, next)
  location.reload()
}
