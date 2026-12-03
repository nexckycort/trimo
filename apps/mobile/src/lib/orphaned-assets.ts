import type { Asset } from '@trimo/core'

export const orphanedAssets = <T extends Pick<Asset, 'id'>>(
  assets: readonly T[],
  undecodedOtherProjectFiles: readonly string[]
) =>
  assets.filter(
    (asset) =>
      !undecodedOtherProjectFiles.some((json) => json.includes(asset.id))
  )
