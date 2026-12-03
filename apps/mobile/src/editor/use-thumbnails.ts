import { Skia, type SkImage } from '@shopify/react-native-skia'
import type { Asset } from '@trimo/core'
import { useEffect, useState } from 'react'
import { TrimoEngine } from 'trimo-engine'

export type AssetThumbnails = { images: SkImage[]; stepUs: number }

const THUMB_SIZE = 160
const MAX_THUMBS = 60

export const useThumbnails = (assets: Record<string, Asset>) => {
  const [thumbnails, setThumbnails] = useState<Record<string, AssetThumbnails>>(
    {}
  )

  useEffect(() => {
    const missing = Object.values(assets).filter(
      (asset) => !(asset.id in thumbnails)
    )
    if (missing.length === 0) return
    let cancelled = false
    void Promise.all(missing.map(loadThumbnails)).then((loaded) => {
      if (cancelled) return
      setThumbnails((current) => ({
        ...current,
        ...Object.fromEntries(loaded),
      }))
    })
    return () => {
      cancelled = true
    }
  }, [assets, thumbnails])

  return thumbnails
}

const loadThumbnails = async (
  asset: Asset
): Promise<[string, AssetThumbnails]> => {
  const stepUs = Math.max(1_000_000, Math.ceil(asset.durationUs / MAX_THUMBS))
  const count =
    asset.kind === 'image'
      ? 1
      : Math.max(1, Math.ceil(asset.durationUs / stepUs))
  const uris = await TrimoEngine.generateThumbnails(
    asset.uri,
    Array.from({ length: count }, (_, i) => i * stepUs),
    THUMB_SIZE
  )
  const images = await Promise.all(uris.map(loadImage))
  return [
    asset.id,
    {
      images: images.filter((image): image is SkImage => image !== null),
      stepUs: asset.kind === 'image' ? Number.POSITIVE_INFINITY : stepUs,
    },
  ]
}

const loadImage = async (uri: string) =>
  Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri))
