import { enHome } from './en-home.ts'
import { enWebProjects } from './en-web-projects.ts'
import { enWeb } from './en-web.ts'
import { esHome } from './es-home.ts'
import { esWebProjects } from './es-web-projects.ts'
import { esWeb } from './es-web.ts'

export { type Language, LANGUAGE_NAMES, LANGUAGES } from './languages.ts'

export const en = { ...enHome, ...enWeb, ...enWebProjects }
export const es: typeof en = { ...esHome, ...esWeb, ...esWebProjects }
