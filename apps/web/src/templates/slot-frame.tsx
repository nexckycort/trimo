import type { Asset } from '@trimo/core'
import { useEffect, useState } from 'react'
import MovieIcon from '~icons/material-symbols/movie-outline'
import { renderFrame } from '@/media/thumbnails'

export function SlotFrame({
  asset,
  atUs,
  size = THUMBNAIL,
}: {
  asset: Asset | undefined
  atUs: number
  size?: { width: number; height: number }
}) {
  const url = useFrameUrl(asset, atUs, size.width, size.height)
  if (!url) return <MovieIcon className='size-6 text-muted-foreground' />
  return (
    <img src={url} alt='' decoding='async' className='size-full object-cover' />
  )
}

const THUMBNAIL = { width: 320, height: 180 }

const useFrameUrl = (
  asset: Asset | undefined,
  atUs: number,
  width: number,
  height: number
) => {
  const key = asset ? `${asset.id}@${atUs}@${width}x${height}` : null
  const [loaded, setLoaded] = useState<{ key: string; url: string } | null>(
    null
  )
  useEffect(() => {
    if (!asset || !key) return undefined
    const state: { cancelled: boolean; url: string | null } = {
      cancelled: false,
      url: null,
    }
    void frameBlob(asset, atUs, { width, height }, key).then((blob) => {
      if (!blob || state.cancelled) return
      state.url = URL.createObjectURL(blob)
      setLoaded({ key, url: state.url })
    })
    return () => {
      state.cancelled = true
      if (state.url) URL.revokeObjectURL(state.url)
    }
  }, [asset, atUs, width, height, key])
  return loaded?.key === key ? loaded.url : null
}

const frameBlob = (
  asset: Asset,
  atUs: number,
  size: { width: number; height: number },
  key: string
) => {
  const cached = frames.get(key)
  if (cached) return cached
  const blob = renderFrame(asset, atUs, size).catch(() => null)
  const oldest = frames.keys().next()
  if (frames.size >= MAX_FRAMES && !oldest.done) frames.delete(oldest.value)
  void blob.then((frame) => {
    if (!frame && frames.get(key) === blob) frames.delete(key)
  })
  frames.set(key, blob)
  return blob
}

const MAX_FRAMES = 48
const frames = new Map<string, Promise<Blob | null>>()
