import type { Asset, Overlay } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { File, Paths } from 'expo-file-system'
import { useEffect, useState } from 'react'
import { TrimoEngine } from 'trimo-engine'
import { useProxies } from '../proxy-store'
import { overlaySourceUs } from './lift'

export type OverlayImage = { uri: string; atUs: number | null }

export const useOverlayImage = (
  overlay: Overlay,
  asset: Asset,
  initialUs: number,
  longSide: number
) => {
  const proxyUri = useProxies((state) => state.uris[asset.id])
  const [atUs, setAtUs] = useState(initialUs)
  const [frame, setFrame] = useState<OverlayImage | null>(null)
  const video = asset.kind === 'video'
  const uri = proxyUri ?? asset.uri
  const sourceUs = video ? overlaySourceUs(overlay, atUs) : null

  useEffect(() => {
    if (sourceUs === null || longSide === 0) return undefined
    const file = new File(Paths.cache, `overlay-${randomUUID()}.jpg`)
    const extracting = TrimoEngine.extractFrame(
      uri,
      sourceUs,
      longSide,
      file.uri
    )
    const current = { stale: false }
    void extracting.then(
      (extracted) => current.stale || setFrame({ uri: extracted, atUs }),
      () => current.stale || setFrame(null)
    )
    const remove = () => file.exists && file.delete()
    return () => {
      current.stale = true
      void extracting.then(remove, remove)
    }
  }, [uri, sourceUs, longSide, atUs])

  if (!video) return { image: { uri: asset.uri, atUs: null }, refresh: null }
  return { image: frame, refresh: setAtUs }
}
