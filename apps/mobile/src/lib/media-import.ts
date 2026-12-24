import {
  type Asset,
  type CompressSource,
  isGalleryUri,
  MIN_CLIP_US,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as DocumentPicker from 'expo-document-picker'
import { Directory, File, Paths } from 'expo-file-system'
import * as ImagePicker from 'expo-image-picker'
import { Image } from 'react-native'
import { type PickedMedia, TrimoEngine } from 'trimo-engine'
import { isVideoFile } from '@/lib/media-files'
import { busyWhile } from './busy'
import { reportAndReturn } from './nexo'

export const pickMedia = (selectionLimit = 0) =>
  busyWhile(() => launchPicker(true, selectionLimit))

export const pickOneMedia = async () =>
  (await busyWhile(() => launchPicker(false))).at(0)

const launchPicker = async (
  allowsMultipleSelection: boolean,
  selectionLimit = 0
): Promise<Asset[]> => {
  if (TrimoEngine.pickMedia)
    return (
      await TrimoEngine.pickMedia({
        videosOnly: false,
        multiple: allowsMultipleSelection,
        limit: selectionLimit,
        keepAccess: true,
        copyDirectory: libraryDir().uri,
      })
    ).map(fromGallery)
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['videos', 'images'],
    allowsMultipleSelection,
    selectionLimit,
    orderedSelection: true,
    videoExportPreset: ImagePicker.VideoExportPreset.Passthrough,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
  })
  if (result.canceled) return []
  return Promise.all(result.assets.map(toAsset))
}

const fromGallery = (picked: PickedMedia): Asset => ({
  id: randomUUID(),
  uri: picked.uri,
  kind: picked.kind,
  durationUs: Math.round(picked.durationUs),
  width: picked.width,
  height: picked.height,
})

export const importSharedMedia = async (
  uris: readonly string[]
): Promise<Asset[]> => {
  if (TrimoEngine.importMedia)
    return (await TrimoEngine.importMedia([...uris], libraryDir().uri)).map(
      fromGallery
    )
  const assets = await Promise.all(
    uris.map((uri) =>
      isVideoFile(uri) ? importRecording(uri) : importPhoto(uri)
    )
  )
  return assets.filter((asset) => asset !== null)
}

const importPhoto = async (uri: string): Promise<Asset> => {
  const size = await Image.getSize(uri)
  const id = randomUUID()
  return {
    id,
    uri: await moveIntoLibrary(uri, id),
    kind: 'image',
    durationUs: 0,
    width: size.width,
    height: size.height,
  }
}

export type PickedVideo = CompressSource & { uri: string }

export const pickVideos = () => busyWhile(() => launchVideoPicker(true, false))

const AUDIO_PROBE_US = 10_000

export const pickVideoSound = () =>
  busyWhile(async (): Promise<Asset | 'silent' | null> => {
    const video = (await launchVideoPicker(false, true)).at(0)
    if (!video) return null
    const hasAudio = await TrimoEngine.measureAudioEnergy(
      video.uri,
      0,
      AUDIO_PROBE_US
    )
      .then((energy) => energy.hasAudio)
      .catch(reportAndReturn('media-import', false))
    if (!hasAudio) {
      discardPicked([video])
      return 'silent'
    }
    const id = randomUUID()
    return {
      id,
      uri: isGalleryUri(video.uri)
        ? video.uri
        : await moveIntoLibrary(video.uri, id),
      kind: 'video',
      durationUs: video.durationUs,
      width: video.width,
      height: video.height,
    }
  })

const launchVideoPicker = async (
  allowsMultipleSelection: boolean,
  keepAccess: boolean
): Promise<PickedVideo[]> => {
  const videos = await launchVideos(allowsMultipleSelection, keepAccess)
  discardPicked(videos.filter((video) => video.durationUs < MIN_CLIP_US))
  return videos.filter((video) => video.durationUs >= MIN_CLIP_US)
}

const launchVideos = async (
  allowsMultipleSelection: boolean,
  keepAccess: boolean
): Promise<PickedVideo[]> => {
  if (TrimoEngine.pickMedia)
    return TrimoEngine.pickMedia({
      videosOnly: true,
      multiple: allowsMultipleSelection,
      limit: 0,
      keepAccess,
      copyDirectory: new Directory(Paths.cache, 'ImagePicker').uri,
    })
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['videos'],
    allowsMultipleSelection,
    orderedSelection: true,
    videoExportPreset: ImagePicker.VideoExportPreset.Passthrough,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
  })
  if (result.canceled) return []
  return Promise.all(result.assets.map(toPickedVideo))
}

export const discardPicked = (videos: readonly Pick<PickedVideo, 'uri'>[]) =>
  videos
    .filter((video) => video.uri.startsWith(Paths.cache.uri))
    .map((video) => new File(video.uri))
    .filter((file) => file.exists)
    .forEach((file) => file.delete())

const toPickedVideo = async (
  picked: ImagePicker.ImagePickerAsset
): Promise<PickedVideo> => {
  const durationUs = Math.round((picked.duration ?? 0) * 1000)
  return {
    uri: picked.uri,
    durationUs:
      durationUs > 0
        ? durationUs
        : Math.round(
            (
              await TrimoEngine.probeVideo(picked.uri).catch(
                reportAndReturn('media-import', null)
              )
            )?.durationUs ?? 0
          ),
    width: picked.width,
    height: picked.height,
    bytes: picked.fileSize ?? new File(picked.uri).size,
  }
}

export const pickAudio = () => busyWhile(launchAudioPicker)

const launchAudioPicker = async (): Promise<Asset | null> => {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'audio/*',
    copyToCacheDirectory: true,
  })
  const picked = result.assets?.[0]
  if (!picked) return null
  const id = randomUUID()
  const uri = await moveIntoLibrary(picked.uri, id)
  const durationUs = Math.round(
    await TrimoEngine.probeAudio(uri).catch(reportAndReturn('media-import', 0))
  )
  if (durationUs < MIN_CLIP_US) {
    new File(uri).delete()
    return null
  }
  return { id, uri, kind: 'audio', durationUs, width: 0, height: 0 }
}

const toAsset = async (
  picked: ImagePicker.ImagePickerAsset
): Promise<Asset> => {
  const id = randomUUID()
  return {
    id,
    uri: await moveIntoLibrary(picked.uri, id),
    kind: picked.type === 'video' ? 'video' : 'image',
    durationUs: Math.round((picked.duration ?? 0) * 1000),
    width: picked.width,
    height: picked.height,
  }
}

export const importRecording = async (uri: string): Promise<Asset | null> => {
  const id = randomUUID()
  const source = new File(uri)
  const target = new File(libraryDir(), `${id}${source.extension}`)
  await source.move(target)
  const probe = await TrimoEngine.probeVideo(target.uri).catch(
    reportAndReturn('media-import', null)
  )
  if (!probe || probe.durationUs < MIN_CLIP_US) {
    target.delete()
    return null
  }
  return {
    id,
    uri: target.uri,
    kind: 'video',
    durationUs: Math.round(probe.durationUs),
    width: probe.width,
    height: probe.height,
  }
}

// The picker hands out files in a cache folder the OS may purge.
export const moveIntoLibrary = async (uri: string, id: string) => {
  const source = new File(uri)
  const target = new File(libraryDir(), `${id}${source.extension}`)
  await source.move(target)
  return target.uri
}

const libraryDir = () => {
  const dir = new Directory(Paths.document, 'media')
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  return dir
}
