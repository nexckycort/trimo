import {
  type ExportSettings,
  exportKind,
  exportResolutions,
  type Project,
} from '@trimo/core'

const MAX_FALLBACKS = 2

export const fallbackResolutions = (
  project: Project,
  settings: ExportSettings
) =>
  exportKind(settings) === 'video'
    ? exportResolutions(project)
        .filter(
          (resolution) => resolution.shortSide < settings.resolution.shortSide
        )
        .sort((a, b) => b.shortSide - a.shortSide)
        .slice(0, MAX_FALLBACKS)
    : []
