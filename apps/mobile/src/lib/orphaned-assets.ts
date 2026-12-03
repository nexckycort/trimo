import type { Asset } from '@trimo/core'

export const orphanedAssets = (
  assets: readonly Asset[],
  undecodedOtherProjectFiles: readonly string[]
) =>
  assets.filter(
    (asset) =>
      !undecodedOtherProjectFiles.some((json) => json.includes(asset.id))
  )
