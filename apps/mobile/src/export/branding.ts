import { type ExportSettings, type Project, withBranding } from '@trimo/core'
import { importBundled } from '@/lib/bundled-media'

const OUTRO = require('../../assets/branding/outro.png')
const OUTRO_SIZE = 1440

export const brandedProject = async (
  project: Project,
  settings: Pick<ExportSettings, 'watermark' | 'watermarkPlace' | 'outro'>
) =>
  withBranding(project, {
    watermark: settings.watermark ? settings.watermarkPlace : null,
    outro: settings.outro
      ? {
          uri: await importBundled(OUTRO, 'trimo-outro.png'),
          width: OUTRO_SIZE,
          height: OUTRO_SIZE,
        }
      : null,
  })
