import type { Asset } from '@trimo/core'

export type MediaFiles = {
  originals: Readonly<Record<string, File>>
  proxies: Readonly<Record<string, File>>
}

export const previewSources = (
  assets: Readonly<Record<string, Asset>>,
  media: MediaFiles
): Readonly<Record<string, Blob>> =>
  Object.fromEntries(
    Object.values(assets).flatMap((asset) => {
      const file = media.proxies[asset.id] ?? media.originals[asset.id]
      return file ? [[asset.uri, file]] : []
    })
  )
