import { type Asset, isGalleryUri, type KeepGoing } from '@trimo/core'
import { Directory, File, Paths } from 'expo-file-system'
import { mapInSlices } from './time-slices'

type Media = Pick<Asset, 'id' | 'uri'>

export const deleteMediaFiles = (assets: readonly Media[]) => {
  if (assets.length === 0) return
  const derived = derivedFiles().map(named)
  assets.forEach((asset) => deleteFilesOf(asset, derived))
}

export const deleteMediaInSlices = async (
  assets: readonly Media[],
  keepGoing: KeepGoing
) => {
  if (assets.length === 0) return
  const derived = await mapInSlices(derivedFiles(), named, keepGoing)
  if (!derived) return
  await mapInSlices(assets, (asset) => deleteFilesOf(asset, derived), keepGoing)
}

const derivedFiles = () => {
  const proxies = new Directory(Paths.document, 'proxies')
  return proxies.exists
    ? proxies.list().filter((entry): entry is File => entry instanceof File)
    : []
}

export const named = (file: File) => ({ file, name: file.name })

const deleteFilesOf = (
  asset: Media,
  derived: readonly ReturnType<typeof named>[]
) =>
  [
    ...(isGalleryUri(asset.uri) ? [] : [new File(asset.uri)]),
    ...derived
      .filter(({ name }) => name.startsWith(`${asset.id}.`))
      .map(({ file }) => file),
  ]
    .filter((file) => file.exists)
    .forEach((file) => file.delete())
