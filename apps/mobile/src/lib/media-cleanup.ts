import { type Asset, isGalleryUri } from '@trimo/core'
import { Directory, File, Paths } from 'expo-file-system'
import { belongsToFinishedAsset } from './orphan-files'
import { type StoredFile, storedFilesIn } from './stored-files'
import { mapInSlices, timeSlices } from './time-slices'

type Media = Pick<Asset, 'id' | 'uri'>

export const deleteMediaFiles = async (assets: readonly Media[]) => {
  if (assets.length === 0) return
  const derived = await storedFilesIn(new Directory(Paths.document, 'proxies'))
  await mapInSlices(
    assets,
    (asset) => deleteFilesOf(asset, derived),
    timeSlices()
  )
}

const deleteFilesOf = (asset: Media, derived: readonly StoredFile[]) =>
  [
    ...(isGalleryUri(asset.uri) ? [] : [new File(asset.uri)]),
    ...derived
      .filter(({ name }) => belongsToFinishedAsset(name, asset.id))
      .map((file) => file.open()),
  ]
    .filter((file) => file.exists)
    .forEach((file) => file.delete())
