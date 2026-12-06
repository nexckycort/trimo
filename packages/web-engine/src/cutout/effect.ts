import type { KeyedMedia, MediaRef } from '../protocol.ts'

type Entry = VideoFrame | AbortController | 'failed'

export const createMatteImages = (
  wake: () => void,
  onError: (error: unknown) => void
) => {
  const entries = new Map<string, Entry>()
  const release = (entry: Entry | undefined) => {
    if (entry instanceof AbortController) entry.abort()
    if (entry instanceof VideoFrame) entry.close()
  }
  return {
    get(source: KeyedMedia) {
      const entry = entries.get(source.key)
      if (entry === 'failed') return null
      if (entry !== undefined)
        return entry instanceof AbortController ? undefined : entry
      const abort = new AbortController()
      entries.set(source.key, abort)
      void loadMatteImage(source.media, abort.signal).then(
        (frame) => {
          if (abort.signal.aborted) {
            frame.close()
            return
          }
          entries.set(source.key, frame)
          wake()
        },
        (error: unknown) => {
          if (abort.signal.aborted) return
          entries.set(source.key, 'failed')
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
    clear() {
      entries.forEach(release)
      entries.clear()
    },
  }
}

export const loadMatteImage = async (media: MediaRef, signal: AbortSignal) => {
  const blob =
    typeof media === 'string'
      ? await fetch(media, { signal }).then((response) => {
          if (!response.ok)
            throw new Error(
              `Could not load the cutout matte: ${response.status}`
            )
          return response.blob()
        })
      : media
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: 'none' })
  try {
    return new VideoFrame(bitmap, { timestamp: 0 })
  } finally {
    bitmap.close()
  }
}

export const cutoutWgsl = `
fn cutoutAlpha(alpha: f32, matte: texture_external, linearSampler: sampler, uv: vec2f, feather: f32) -> f32 {
  let ramp = 0.05 + feather * 0.35;
  var coverage = textureSampleBaseClampToEdge(matte, linearSampler, uv).r;
  if (feather > 0) {
    let step = vec2f(feather * 3.0) / vec2f(textureDimensions(matte));
    for (var y = -1; y <= 1; y++) {
      for (var x = -1; x <= 1; x++) {
        if (x != 0 || y != 0) {
          coverage += textureSampleBaseClampToEdge(matte, linearSampler, uv + vec2f(f32(x), f32(y)) * step).r;
        }
      }
    }
    coverage /= 9.0;
  }
  return alpha * clamp((coverage - (0.5 - ramp)) * (0.5 / ramp), 0.0, 1.0);
}
`
