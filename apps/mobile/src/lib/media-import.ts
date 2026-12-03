import type { Asset } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { Directory, File, Paths } from 'expo-file-system'
import * as ImagePicker from 'expo-image-picker'

export const pickMedia = async (): Promise<Asset[]> => {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['videos', 'images'],
    allowsMultipleSelection: true,
    orderedSelection: true,
    videoExportPreset: ImagePicker.VideoExportPreset.Passthrough,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
  })
  if (result.canceled) return []
  return Promise.all(result.assets.map(toAsset))
}

const toAsset = async (
  picked: ImagePicker.ImagePickerAsset
): Promise<Asset> => {
  const id = randomUUID()
  return {
    id,
    uri: await copyIntoLibrary(picked.uri, id),
    kind: picked.type === 'video' ? 'video' : 'image',
    durationUs: Math.round((picked.duration ?? 0) * 1000),
    width: picked.width,
    height: picked.height,
  }
}

// The picker hands out files in a cache folder the OS may purge.
const copyIntoLibrary = async (uri: string, id: string) => {
  const dir = new Directory(Paths.document, 'media')
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  const source = new File(uri)
  const target = new File(dir, `${id}${source.extension}`)
  await source.copy(target)
  return target.uri
}
