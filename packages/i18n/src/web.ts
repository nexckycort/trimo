import { enHome } from './en-home.ts'
import { enWeb } from './en-web.ts'
import { esHome } from './es-home.ts'
import { esWeb } from './es-web.ts'

export { type Language, LANGUAGE_NAMES, LANGUAGES } from './languages.ts'

export const en = { ...enHome, ...enWeb }
export const es: typeof en = { ...esHome, ...esWeb }
