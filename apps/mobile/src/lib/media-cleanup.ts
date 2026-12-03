import type { Asset } from '@trimo/core'
import { File, Paths } from 'expo-file-system'

export const deleteMediaFiles = (assets: readonly Asset[]) =>
  assets
    .flatMap((asset) => [
      new File(asset.uri),
      new File(Paths.document, 'proxies', `${asset.id}.mp4`),
    ])
    .filter((file) => file.exists)
    .forEach((file) => file.delete())
