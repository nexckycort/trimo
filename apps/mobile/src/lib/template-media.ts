import { type Asset, isPhotoTemplate } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { Directory, File, Paths } from 'expo-file-system'
import { Image } from 'react-native'
import { TrimoEngine } from 'trimo-engine'
import { busyWhile } from './busy'
import { deleteMediaFiles } from './media-cleanup'
import { pickMedia, pickOneMedia } from './media-import'
import { reportAndReturn } from './nexo'

const STILL_LONG_SIDE = 1920

export const pickForSlots = async (templateId: string, count: number) => {
  const assets = await pickMedia(count)
  return isPhotoTemplate(templateId) ? stillsOf(assets) : assets
}

export const pickForSlot = async (templateId: string | undefined) => {
  const asset = await pickOneMedia()
  if (!asset || !templateId || !isPhotoTemplate(templateId)) return asset
  return (await stillsOf([asset])).at(0)
}

const stillsOf = (assets: readonly Asset[]) =>
  busyWhile(async () => {
    const stills = await stillsInTurn(assets)
    deleteMediaFiles(assets.filter((asset) => asset.kind === 'video'))
    return stills
  })

const stillsInTurn = async ([first, ...rest]: readonly Asset[]): Promise<
  Asset[]
> => {
  if (!first) return []
  const still = first.kind === 'video' ? await stillOf(first) : first
  return [...(still ? [still] : []), ...(await stillsInTurn(rest))]
}

const stillOf = async (video: Asset): Promise<Asset | null> => {
  const library = new Directory(Paths.document, 'media')
  if (!library.exists) library.create({ intermediates: true, idempotent: true })
  const id = randomUUID()
  const uri = await TrimoEngine.extractFrame(
    video.uri,
    Math.round(video.durationUs / 2),
    STILL_LONG_SIDE,
    new File(library, `${id}.jpg`).uri
  ).catch(reportAndReturn('template-still', null))
  if (!uri) return null
  const size = await Image.getSize(uri)
  return {
    id,
    uri,
    kind: 'image',
    durationUs: 0,
    width: size.width,
    height: size.height,
  }
}
