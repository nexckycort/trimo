import {
  addBrandMedia,
  type Asset,
  type BrandMedia,
  type MediaCategory,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as DocumentPicker from 'expo-document-picker'
import { File } from 'expo-file-system'
import * as ImagePicker from 'expo-image-picker'
import { Image } from 'react-native'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { busyWhile } from '@/lib/busy'
import { mediaDir } from '@/lib/library'
import { reportAndReturn } from '@/lib/nexo'
import { brandMediaDir, brandMediaUri, persistBrandKit } from './brand-store'

export type MediaSource = 'gallery' | 'files'

const pickBrandMedia = async (category: MediaCategory, source: MediaSource) => {
  const picked = source === 'gallery' ? await fromGallery() : await fromFiles()
  const media = await Promise.all(
    picked.map(async (image) =>
      image
        ? moveIntoBrand(image, category).catch(
            reportAndReturn('brand-import', null)
          )
        : null
    )
  )
  const added = media.filter((item) => item !== null)
  return { added, failed: picked.length - added.length }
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

const fromFiles = async () => {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'image/*',
    multiple: true,
    copyToCacheDirectory: true,
  })
  return Promise.all(
    (result.assets ?? []).map(async (asset) => {
      const size = await Image.getSize(asset.uri).catch(
        reportAndReturn('brand-import', null)
      )
      return size ? { uri: asset.uri, ...size } : null
    })
  )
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
  const library = mediaDir()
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
  const result = await busyWhile(() => pickBrandMedia(category, source)).catch(
    reportAndReturn('brand-import', { added: [], failed: 1 })
  )
  const saved =
    result.added.length > 0 &&
    (await persistBrandKit((kit) => addBrandMedia(kit, result.added)))
  if (result.failed) toast(strings.brand.importFailed(result.failed))
  return saved ? result.added.length : 0
}
