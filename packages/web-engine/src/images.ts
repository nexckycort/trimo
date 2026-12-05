import type { KeyedMedia, MediaRef } from './protocol.ts'
import type { ImageLayer, Renderer } from './renderer.ts'

const MAX_IMAGE_SIDE = 1920

type Entry = ImageLayer | AbortController | 'failed'

export const createImageCache = (
  wake: () => void,
  onError: (error: unknown) => void
) => {
  const entries = new Map<string, Entry>()
  let renderer: Renderer | undefined

  const release = (entry: Entry | undefined) => {
    if (entry instanceof AbortController) entry.abort()
    if (typeof entry === 'object' && 'texture' in entry) entry.texture.destroy()
  }

  return {
    get(source: KeyedMedia) {
      const key = source.key
      const entry = entries.get(key)
      if (entry === 'failed') return null
      if (entry !== undefined)
        return entry instanceof AbortController ? undefined : entry
      const target = renderer
      if (!target) return undefined
      const abort = new AbortController()
      entries.set(key, abort)
      void load(source.media, abort.signal)
        .then((bitmap) => {
          try {
            if (abort.signal.aborted) return
            entries.set(key, target.upload(bitmap))
            wake()
          } finally {
            bitmap.close()
          }
        })
        .catch((error: unknown) => {
          if (abort.signal.aborted) return
          entries.set(key, 'failed')
          onError(error)
          wake()
        })
      return undefined
    },
    retain(keys: ReadonlySet<string>) {
      entries.forEach((entry, key) => {
        if (keys.has(key)) return
        release(entry)
        entries.delete(key)
      })
    },
    attach(next: Renderer | undefined) {
      entries.forEach(release)
      entries.clear()
      renderer = next
    },
    get bytes() {
      let total = 0
      entries.forEach((entry) => {
        if (typeof entry === 'object' && 'bytes' in entry) total += entry.bytes
      })
      return total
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

const fetchBlob = async (uri: string, signal: AbortSignal) => {
  const response = await fetch(uri, { signal })
  if (!response.ok)
    throw new Error(`Could not open image (HTTP ${response.status})`)
  return response.blob()
}
