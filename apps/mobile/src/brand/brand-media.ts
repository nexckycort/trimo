import type { Asset } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as DocumentPicker from 'expo-document-picker'
import { Directory, File, Paths } from 'expo-file-system'
import * as ImagePicker from 'expo-image-picker'
import { Image } from 'react-native'
import { busyWhile } from '@/lib/busy'
import { addBrandMedia, type BrandMedia, type MediaCategory } from './brand-kit'
import { brandMediaDir, brandMediaUri, updateBrandKit } from './brand-store'

export type MediaSource = 'gallery' | 'files'

const pickBrandMedia = async (category: MediaCategory, source: MediaSource) => {
  const picked = source === 'gallery' ? await fromGallery() : await fromFiles()
  const media = await Promise.all(
    picked.map((image) => moveIntoBrand(image, category))
  )
  return media.filter((item) => item !== null)
}

type PickedImage = { uri: string; width: number; height: number }

const fromGallery = async (): Promise<PickedImage[]> => {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    orderedSelection: true,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
  })
  return result.canceled ? [] : result.assets
}

const fromFiles = async (): Promise<PickedImage[]> => {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'image/*',
    multiple: true,
    copyToCacheDirectory: true,
  })
  const sized = await Promise.all(
    (result.assets ?? []).map(async (asset) => {
      const size = await Image.getSize(asset.uri).catch(() => null)
      return size ? { uri: asset.uri, ...size } : null
    })
  )
  return sized.filter((image) => image !== null)
}

const moveIntoBrand = async (
  image: PickedImage,
  category: MediaCategory
): Promise<BrandMedia | null> => {
  if (image.width <= 0 || image.height <= 0) return null
  const id = randomUUID()
  const source = new File(image.uri)
  const file = `${id}${source.extension || '.png'}`
  await source.move(new File(brandMediaDir(), file))
  return {
    id,
    category,
    file,
    width: Math.round(image.width),
    height: Math.round(image.height),
  }
}

export const brandMediaAsset = async (media: BrandMedia): Promise<Asset> => {
  const id = `brand-${media.id}`
  const library = new Directory(Paths.document, 'media')
  if (!library.exists) library.create({ intermediates: true, idempotent: true })
  const source = new File(brandMediaUri(media))
  const target = new File(library, `${id}${source.extension}`)
  if (!target.exists) await source.copy(target)
  return {
    id,
    uri: target.uri,
    kind: 'image',
    durationUs: 0,
    width: media.width,
    height: media.height,
  }
}

export const importBrandMedia = async (
  category: MediaCategory,
  source: MediaSource
) => {
  const added = await busyWhile(() => pickBrandMedia(category, source))
  updateBrandKit((kit) => addBrandMedia(kit, added))
  return added.length
}
