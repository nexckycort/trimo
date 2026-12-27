import type { KeyedMedia, MediaRef } from './protocol.ts'
import { RasterCache } from './raster-cache.ts'
import type { ImageLayer, Renderer } from './renderer.ts'

const MAX_IMAGE_SIDE = 1920

const IMAGE_BUDGET_BYTES = 64 * 1024 * 1024

export const createImageCache = (
  wake: () => void,
  onError: (error: unknown) => void
) => {
  const pending = new Map<string, AbortController>()
  const failed = new Set<string>()
  const rasters = new RasterCache<string, ImageLayer>(
    IMAGE_BUDGET_BYTES,
    (layer) => layer.texture.destroy()
  )
  let renderer: Renderer | undefined

  return {
    beginTick: () => rasters.beginTick(),
    endTick: () => rasters.endTick(),
    get(source: KeyedMedia) {
      const key = source.key
      if (failed.has(key)) return null
      const cached = rasters.get(key)
      if (cached) return cached
      if (pending.has(key)) return undefined
      const target = renderer
      if (!target) return undefined
      const abort = new AbortController()
      pending.set(key, abort)
      void load(source.media, abort.signal)
        .then((bitmap) => {
          try {
            if (abort.signal.aborted) return
            const layer = target.upload(bitmap)
            rasters.put(key, layer, layer.bytes)
            pending.delete(key)
            wake()
          } finally {
            bitmap.close()
          }
        })
        .catch((error: unknown) => {
          if (abort.signal.aborted) return
          pending.delete(key)
          failed.add(key)
          onError(error)
          wake()
        })
      return undefined
    },
    retain(keys: ReadonlySet<string>) {
      for (const [key, abort] of pending) {
        if (keys.has(key)) continue
        abort.abort()
        pending.delete(key)
      }
      for (const key of failed) if (!keys.has(key)) failed.delete(key)
      rasters.retain(keys)
    },
    attach(next: Renderer | undefined) {
      pending.forEach((abort) => abort.abort())
      pending.clear()
      failed.clear()
      rasters.clear()
      renderer = next
    },
    get bytes() {
      return rasters.bytes
    },
  }
}

const load = async (source: MediaRef, signal: AbortSignal) => {
  const blob =
    typeof source === 'string' ? await fetchBlob(source, signal) : source
  const decoded = await createImageBitmap(blob, {
    imageOrientation: 'from-image',
  })
  const scale = Math.min(
    1,
    MAX_IMAGE_SIDE / Math.max(decoded.width, decoded.height)
  )
  if (scale === 1) return decoded
  try {
    signal.throwIfAborted()
    return await createImageBitmap(decoded, {
      resizeWidth: Math.max(1, Math.round(decoded.width * scale)),
      resizeHeight: Math.max(1, Math.round(decoded.height * scale)),
      resizeQuality: 'high',
    })
  } finally {
    decoded.close()
  }
}

export const fetchBlob = async (uri: string, signal: AbortSignal) => {
  const response = await fetch(uri, { signal })
  if (!response.ok)
    throw new Error(`Could not open image (HTTP ${response.status})`)
  return response.blob()
}
