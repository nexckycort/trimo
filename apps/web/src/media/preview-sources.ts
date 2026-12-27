import type { Asset } from '@trimo/core'
import type { MediaSources, PreviewSources } from '@trimo/web-engine'

export type MediaFiles = {
  originals: Readonly<Record<string, File>>
  proxies: Readonly<Record<string, File>>
  missing: Readonly<Record<string, true>>
}

export const withOriginal = (
  media: MediaFiles,
  id: string,
  file: File
): MediaFiles => {
  const missing = { ...media.missing }
  delete missing[id]
  return { ...media, originals: { ...media.originals, [id]: file }, missing }
}

const MISSING = new Blob()

export const mediaLoading = (
  assets: Readonly<Record<string, Asset>>,
  media: MediaFiles
) =>
  Object.values(assets).some(
    (asset) => !media.originals[asset.id] && !media.missing[asset.id]
  )

export const previewSources = (
  assets: Readonly<Record<string, Asset>>,
  media: MediaFiles
): PreviewSources =>
  Object.fromEntries(
    Object.values(assets).map((asset) => {
      const original = media.originals[asset.id] ?? MISSING
      const proxy = media.proxies[asset.id]
      return [asset.uri, proxy ? { original, proxy } : { original }]
    })
  )

export const timelineSources = (
  assets: Readonly<Record<string, Asset>>,
  media: MediaFiles
): MediaSources =>
  Object.fromEntries(
    Object.values(assets)
      .filter((asset) => !media.missing[asset.id])
      .map((asset) => {
        const original = media.originals[asset.id]
        return [
          asset.id,
          original
            ? {
                kind: asset.kind,
                visual: media.proxies[asset.id] ?? original,
                audio: original,
              }
            : null,
        ]
      })
  )
