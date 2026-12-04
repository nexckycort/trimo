import { Skia, type SkImage } from '@shopify/react-native-skia'
import type { Asset } from '@trimo/core'
import { useEffect, useRef } from 'react'
import { useSharedValue } from 'react-native-reanimated'
import { scheduleOnUI } from 'react-native-worklets'
import { TrimoEngine } from 'trimo-engine'
import { backgroundJobs } from '@/lib/job-queue'
import { useProxies } from './proxy-store'

export type AssetThumbnails = { images: SkImage[]; stepUs: number }

const THUMB_SIZE = 160
const MAX_THUMBS = 60
const DECODE_BATCH = 6
const MAX_ATTEMPTS = 3
const RETRY_DELAY_MS = 3000
const DISPOSE_DELAY_MS = 1000

export const useThumbnails = (assets: Record<string, Asset>) => {
  const thumbnails = useSharedValue<Record<string, AssetThumbnails>>({})
  const requested = useRef(new Set<string>())
  const loaded = useRef<Record<string, AssetThumbnails>>({})

  useEffect(
    () => () => {
      disposeLater(Object.values(loaded.current))
      loaded.current = {}
      requested.current.clear()
    },
    []
  )

  useEffect(() => {
    const gone = Object.keys(loaded.current).filter((id) => !(id in assets))
    if (gone.length > 0) {
      disposeLater(gone.map((id) => loaded.current[id]!))
      gone.forEach((id) => requested.current.delete(id))
      loaded.current = Object.fromEntries(
        Object.entries(loaded.current).filter(([id]) => id in assets)
      )
      thumbnails.set(loaded.current)
    }
    const wanted = (asset: Asset) => requested.current.has(asset.id)
    const load = (asset: Asset, attempt: number) =>
      backgroundJobs
        .run('preview', () => loadThumbnails(asset))
        .then(
          (result) => {
            if (!wanted(asset)) return disposeLater([result])
            loaded.current = { ...loaded.current, [asset.id]: result }
            thumbnails.set(loaded.current)
          },
          () => {
            if (attempt + 1 >= MAX_ATTEMPTS) return
            setTimeout(
              () => wanted(asset) && load(asset, attempt + 1),
              RETRY_DELAY_MS * (attempt + 1)
            )
          }
        )
    Object.values(assets)
      .filter((asset) => asset.kind !== 'audio' && !wanted(asset))
      .forEach((asset) => {
        requested.current.add(asset.id)
        void load(asset, 0)
      })
  }, [assets, thumbnails])

  return thumbnails
}

const loadThumbnails = async (asset: Asset): Promise<AssetThumbnails> => {
  const stepUs = Math.max(1_000_000, Math.ceil(asset.durationUs / MAX_THUMBS))
  const count =
    asset.kind === 'image'
      ? 1
      : Math.max(1, Math.ceil(asset.durationUs / stepUs))
  const uris = await TrimoEngine.generateThumbnails(
    useProxies.getState().uris[asset.id] ?? asset.uri,
    Array.from({ length: count }, (_, i) => i * stepUs),
    THUMB_SIZE
  )
  const images = await decodeInBatches(uris)
  if (images.length === 0) throw new Error('No thumbnails decoded')
  return {
    images,
    stepUs: asset.kind === 'image' ? Number.POSITIVE_INFINITY : stepUs,
  }
}

const decodeInBatches = async (uris: string[], done: SkImage[] = []) => {
  if (uris.length === 0) return done
  const batch = await Promise.all(
    uris
      .slice(0, DECODE_BATCH)
      .map(async (uri) =>
        Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri))
      )
  )
  await new Promise((resolve) => setTimeout(resolve, 0))
  return decodeInBatches(uris.slice(DECODE_BATCH), [
    ...done,
    ...batch.filter((image): image is SkImage => image !== null),
  ])
}

const disposeLater = (sets: AssetThumbnails[]) => {
  const images = sets.flatMap((set) => set.images)
  if (images.length === 0) return
  // On the UI thread, once the timeline has redrawn without them: a disposed image throws when drawn.
  setTimeout(
    () =>
      scheduleOnUI(() => {
        'worklet'
        images.forEach((image) => image.dispose())
      }),
    DISPOSE_DELAY_MS
  )
}
