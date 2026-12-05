export { type Strings, en } from './en.ts'
export { es } from './es.ts'

export const LANGUAGES = ['es', 'en'] as const

export type Language = (typeof LANGUAGES)[number]

export const LANGUAGE_NAMES = { es: 'Español', en: 'English' } as const
