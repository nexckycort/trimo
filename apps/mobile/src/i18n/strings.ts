import { getLocales } from 'expo-localization'
import { en } from './en'
import { es } from './es'
import { savedLanguage } from './language'

const device = getLocales()[0]

const FALLBACK_LOCALES = { es: 'es', en: 'en-US' } as const

export const language =
  savedLanguage() ?? (device.languageCode === 'es' ? 'es' : 'en')

export const strings = language === 'es' ? es : en

export const locale =
  device.languageCode === language
    ? device.languageTag
    : FALLBACK_LOCALES[language]
