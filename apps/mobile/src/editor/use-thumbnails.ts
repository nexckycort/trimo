import { Skia, type SkImage } from '@shopify/react-native-skia'
import type { Asset, Overlay, PlacedClip } from '@trimo/core'
import { useEffect, useRef } from 'react'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnUI } from 'react-native-worklets'
import { TrimoEngine } from 'trimo-engine'
import { thumbnailJobs } from '@/lib/job-queue'
import { useProxies } from './proxy-store'
import { loadOrder, passKey } from './thumbnail-order'
import { loadThumbnailPasses } from './thumbnail-passes'

export type AssetThumbnails = { images: SkImage[]; stepUs: number }

export const THUMB_SIZE = 160
const DECODE_BATCH = 6
const MAX_ATTEMPTS = 3
const RETRY_DELAY_MS = 3000
const DISPOSE_DELAY_MS = 1000
const NOTHING_PLACED = loadOrder([], [], [], () => 0)

export const useThumbnails = (input: {
  assets: Record<string, Asset>
  clips: readonly PlacedClip[]
  overlays: readonly Overlay[]
  playheadUs: SharedValue<number>
}) => {
  const assets = input.assets
  const clips = input.clips
  const overlays = input.overlays
  const playheadUs = input.playheadUs
  const thumbnails = useSharedValue<Record<string, AssetThumbnails>>({})
  const requested = useRef(new Set<string>())
  const loaded = useRef<Record<string, AssetThumbnails>>({})
  const order = useRef(NOTHING_PLACED)

  useEffect(
    () => () => {
      disposeLater(Object.values(loaded.current))
      loaded.current = {}
      thumbnails.set(loaded.current)
      requested.current.clear()
    },
    [thumbnails]
  )

  useEffect(() => {
    order.current = loadOrder(Object.keys(assets), clips, overlays, () =>
      playheadUs.get()
    )
    return thumbnailJobs.sortBy(order.current)
  }, [assets, clips, overlays, playheadUs])

  useEffect(() => {
    requested.current.forEach((id) => {
      if (!(id in assets)) requested.current.delete(id)
    })
    const gone = Object.keys(loaded.current).filter((id) => !(id in assets))
    if (gone.length > 0) {
      disposeLater(gone.map((id) => loaded.current[id]!))
      loaded.current = Object.fromEntries(
        Object.entries(loaded.current).filter(([id]) => id in assets)
      )
      thumbnails.set(loaded.current)
    }
    const wanted = (asset: Asset) => requested.current.has(asset.id)
    const show = (asset: Asset, result: AssetThumbnails) => {
      if (!wanted(asset)) return disposeLater([result])
      const id = asset.id
      const previous = loaded.current[id]
      loaded.current = { ...loaded.current, [id]: result }
      thumbnails.modify((current) => {
        'worklet'
        current[id] = result
        return current
      })
      if (previous) disposeLater([previous])
    }
    const load = (asset: Asset, attempt: number) =>
      loadThumbnailPasses(
        asset,
        () => wanted(asset),
        async (timesUs, stepUs) => {
          const uri = useProxies.getState().uris[asset.id] ?? asset.uri
          show(asset, await thumbnailsAt(uri, timesUs, stepUs))
        }
      ).catch(() => {
        if (attempt + 1 >= MAX_ATTEMPTS) return
        setTimeout(
          () => wanted(asset) && load(asset, attempt + 1),
          RETRY_DELAY_MS * (attempt + 1)
        )
      })
    const places = order.current()
    const awayUs = (asset: Asset) =>
      places.get(passKey(asset.id, 'cover')) ?? Number.MAX_SAFE_INTEGER
    Object.values(assets)
      .filter((asset) => asset.kind !== 'audio' && !wanted(asset))
      .sort((a, b) => awayUs(a) - awayUs(b))
      .forEach((asset) => {
        requested.current.add(asset.id)
        void load(asset, 0)
      })
  }, [assets, thumbnails])

  return thumbnails
}

const thumbnailsAt = async (
  uri: string,
  timesUs: number[],
  stepUs: number
): Promise<AssetThumbnails> => {
  const images = await decodeInBatches(
    await TrimoEngine.generateThumbnails(uri, timesUs, THUMB_SIZE)
  )
  if (images.length === 0) throw new Error('No thumbnails decoded')
  return { images, stepUs }
}

export const decodeInBatches = async (
  uris: string[],
  done: SkImage[] = []
): Promise<SkImage[]> => {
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

export const disposeLater = (sets: AssetThumbnails[]) => {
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
