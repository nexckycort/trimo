export const LANGUAGES = ['es', 'en'] as const

export type Language = (typeof LANGUAGES)[number]

export const LANGUAGE_NAMES = { es: 'Español', en: 'English' } as const
