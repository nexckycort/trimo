import type { EngineCutout } from '@trimo/core'
import { FrameStream } from '../decode.ts'
import type { KeyedMedia } from '../protocol.ts'

export const openCutoutSource = async (
  kind: EngineCutout['kind'],
  source: KeyedMedia,
  startUs: number,
  wake: () => void,
  onError: (error: unknown) => void
) => {
  if (kind === 'video') return new FrameStream(source, startUs, wake, onError)
  const blob =
    typeof source.media === 'string'
      ? await fetch(source.media).then((response) => {
          if (!response.ok)
            throw new Error(
              `Could not load the cutout matte: ${response.status}`
            )
          return response.blob()
        })
      : source.media
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: 'none' })
  try {
    const frame = new VideoFrame(bitmap, { timestamp: 0 })
    return {
      seek: () => {},
      frameAt: () => frame,
      close: () => frame.close(),
    }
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
