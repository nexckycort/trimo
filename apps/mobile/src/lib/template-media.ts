import {
  addStills,
  type Asset,
  isPhotoTemplate,
  isTunnel,
  missingShots,
  missingStills,
  type Project,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { Directory, File, Paths } from 'expo-file-system'
import { Image } from 'react-native'
import { TrimoEngine } from 'trimo-engine'
import { loadTunnelWhites } from './built-in-templates'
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

export const nestedStills = async (project: Project) => [
  ...(isTunnel(project) ? await loadTunnelWhites() : []),
  ...(await smallStillsInTurn(missingStills(project))),
  ...(await shotsTwoAtATime(missingShots(project))),
]

export const withNestedStills = async (project: Project) =>
  addStills(project, await nestedStills(project))

const shotsTwoAtATime = async (
  slots: ReturnType<typeof missingShots>
): Promise<Asset[]> => {
  const lanes = [0, 1].map((lane) =>
    shotsInTurn(slots.filter((_, index) => index % 2 === lane))
  )
  return (await Promise.all(lanes)).flat()
}

const shotsInTurn = async ([first, ...rest]: ReturnType<
  typeof missingShots
>): Promise<Asset[]> => {
  if (!first) return []
  const library = mediaLibrary()
  const files = first.shots.map((shot) => ({
    shot,
    uri: new File(library, `${shot.id}.jpg`).uri,
  }))
  const taken = await TrimoEngine.extractShots(
    first.asset.uri,
    files.map(({ shot, uri }) => ({
      ...shot.crop,
      timeUs: shot.timeUs,
      maxSize: shot.maxSize,
      outputUri: uri,
    }))
  )
    .then(() => true)
    .catch(reportAndReturn('template-shots', false))
  const stills = files
    .filter(({ uri }) => taken || new File(uri).exists)
    .map(({ shot, uri }): Asset => ({
      id: shot.id,
      uri,
      kind: 'image',
      durationUs: 0,
      width: shot.maxSize,
      height: Math.round((shot.maxSize * 9) / 16),
    }))
  return [...stills, ...(await shotsInTurn(rest))]
}

const mediaLibrary = () => {
  const library = new Directory(Paths.document, 'media')
  if (!library.exists) library.create({ intermediates: true, idempotent: true })
  return library
}

const smallStillsInTurn = async ([first, ...rest]: ReturnType<
  typeof missingStills
>): Promise<Asset[]> => {
  if (!first) return []
  const still = await stillAt(first.asset, {
    id: first.stillId,
    timeUs: Math.max(0, Math.min(first.atUs, first.asset.durationUs - 1)),
    longSide: first.longSide,
  })
  return [...(still ? [still] : []), ...(await smallStillsInTurn(rest))]
}

const stillOf = (video: Asset) =>
  stillAt(video, {
    id: randomUUID(),
    timeUs: Math.round(video.durationUs / 2),
    longSide: STILL_LONG_SIDE,
  })

const stillAt = async (
  video: Asset,
  { id, timeUs, longSide }: { id: string; timeUs: number; longSide: number }
): Promise<Asset | null> => {
  const library = mediaLibrary()
  const uri = await TrimoEngine.extractFrame(
    video.uri,
    timeUs,
    longSide,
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
