import type { Asset } from '@trimo/core'

export const videoAsset = (
  id = 'a',
  uri = id,
  width = 100,
  height = width
): Asset => ({
  id,
  uri,
  kind: 'video',
  durationUs: 8_000_000,
  width,
  height,
})

export const audioAsset = (id = 'a', uri = id): Asset => ({
  id,
  uri,
  kind: 'audio',
  durationUs: 8_000_000,
  width: 0,
  height: 0,
})
