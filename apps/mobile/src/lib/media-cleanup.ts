import { type Asset, isGalleryUri } from '@trimo/core'
import { Directory, File, Paths } from 'expo-file-system'

export const deleteMediaFiles = (
  assets: readonly Pick<Asset, 'id' | 'uri'>[]
) => {
  if (assets.length === 0) return
  const proxies = new Directory(Paths.document, 'proxies')
  const derived = proxies.exists
    ? proxies.list().filter((entry): entry is File => entry instanceof File)
    : []
  assets
    .flatMap((asset) => [
      ...(isGalleryUri(asset.uri) ? [] : [new File(asset.uri)]),
      ...derived.filter((file) => file.name.startsWith(`${asset.id}.`)),
    ])
    .filter((file) => file.exists)
    .forEach((file) => file.delete())
}
