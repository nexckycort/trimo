import type { Asset } from '@trimo/core'
import type { PickedMedia } from 'trimo-engine'

export const pickedAsset = (
  picked: Omit<PickedMedia, 'bytes'>,
  id: string
): Asset => ({
  id,
  uri: picked.uri,
  kind: picked.kind,
  durationUs: Math.round(picked.durationUs),
  width: picked.width,
  height: picked.height,
})
