import type { Asset, Project } from './project.ts'

export const storedFiles = (project: Project) => [
  ...Object.values(project.assets),
  ...Object.values(project.luts ?? {}),
  ...Object.values(project.fonts ?? {}),
]

export const orphanedAssets = <T extends Pick<Asset, 'id'>>(
  assets: readonly T[],
  undecodedOtherProjectFiles: readonly string[]
) =>
  assets.filter(
    (asset) =>
      !undecodedOtherProjectFiles.some((json) => json.includes(asset.id))
  )
