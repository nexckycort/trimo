import { enExport } from './en-export.ts'
import { enHome } from './en-home.ts'
import { enWebArchive } from './en-web-archive.ts'
import { enWebMedia } from './en-web-media.ts'
import { enWebProjects } from './en-web-projects.ts'
import { enWeb } from './en-web.ts'
import { esExport } from './es-export.ts'
import { esHome } from './es-home.ts'
import { esWebArchive } from './es-web-archive.ts'
import { esWebMedia } from './es-web-media.ts'
import { esWebProjects } from './es-web-projects.ts'
import { esWeb } from './es-web.ts'

export { type Language, LANGUAGE_NAMES, LANGUAGES } from './languages.ts'

export const en = {
  ...enHome,
  ...enExport,
  ...enWeb,
  ...enWebProjects,
  ...enWebMedia,
  ...enWebArchive,
}
export const es: typeof en = {
  ...esHome,
  ...esExport,
  ...esWeb,
  ...esWebProjects,
  ...esWebMedia,
  ...esWebArchive,
}
