import {
  RECORDER_QUALITY_HEIGHT,
  RECORDER_QUALITY_WIDTH,
  type RecorderQuality,
} from '@trimo/core'

export const qualityConstraints = (quality: RecorderQuality) => ({
  width: { ideal: RECORDER_QUALITY_WIDTH[quality] },
  height: { ideal: RECORDER_QUALITY_HEIGHT[quality] },
})

export const qualityShortfall = (
  quality: RecorderQuality,
  size: { width?: number; height?: number }
) => {
  if (!size.width || !size.height) return null
  const shortSide = Math.min(size.width, size.height)
  return shortSide >= RECORDER_QUALITY_HEIGHT[quality] * 0.95
    ? null
    : `${shortSide}p`
}
