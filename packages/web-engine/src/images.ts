import type { KeyedMedia, MediaRef } from './protocol.ts'
import type { ImageLayer, Renderer } from './renderer.ts'

const MAX_IMAGE_SIDE = 1920

type Entry = ImageLayer | 'loading' | 'failed'

export const createImageCache = (
  wake: () => void,
  onError: (error: unknown) => void
) => {
  const entries = new Map<string, Entry>()
  let renderer: Renderer | undefined

  const release = (entry: Entry | undefined) => {
    if (typeof entry === 'object') entry.texture.destroy()
  }

  return {
    get(source: KeyedMedia) {
      const key = source.key
      const entry = entries.get(key)
      if (entry === 'failed') return null
      if (entry !== undefined) return entry === 'loading' ? undefined : entry
      const target = renderer
      if (!target) return undefined
      entries.set(key, 'loading')
      void load(source.media).then(
        (bitmap) => {
          if (entries.get(key) !== 'loading' || renderer !== target) {
            bitmap.close()
            return
          }
          entries.set(key, target.upload(bitmap))
          bitmap.close()
          wake()
        },
        (error: unknown) => {
          if (entries.get(key) !== 'loading') return
          entries.set(key, 'failed')
          onError(error)
          wake()
        }
      )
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
        if (typeof entry === 'object') total += entry.bytes
      })
      return total
    },
  }
}

const load = async (source: MediaRef) => {
  const blob = typeof source === 'string' ? await fetchBlob(source) : source
  const decoded = await createImageBitmap(blob, {
    imageOrientation: 'from-image',
  })
  const scale = Math.min(
    1,
    MAX_IMAGE_SIDE / Math.max(decoded.width, decoded.height)
  )
  if (scale === 1) return decoded
  const resized = await createImageBitmap(decoded, {
    resizeWidth: Math.max(1, Math.round(decoded.width * scale)),
    resizeHeight: Math.max(1, Math.round(decoded.height * scale)),
    resizeQuality: 'high',
  })
  decoded.close()
  return resized
}

const fetchBlob = async (uri: string) => {
  const response = await fetch(uri)
  if (!response.ok)
    throw new Error(`Could not open image (HTTP ${response.status})`)
  return response.blob()
}
