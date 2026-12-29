import {
  type Asset,
  type CompressSource,
  isGalleryUri,
  MIN_CLIP_US,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as DocumentPicker from 'expo-document-picker'
import { Directory, File, Paths } from 'expo-file-system'
import { Image } from 'react-native'
import { type PickedMedia, TrimoEngine } from 'trimo-engine'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { isVideoFile } from '@/lib/media-files'
import { busyWhile } from './busy'
import { libraryDir, mediaDir } from './library'
import { recordingNotReady, retryMedia } from './media-retry'
import { reportAndReturn, reportError } from './nexo'

export const pickMedia = (selectionLimit = 0) =>
  busyWhile(() => launchPicker(true, selectionLimit))

export const pickOneMedia = async () =>
  (await busyWhile(() => launchPicker(false))).at(0)

const launchPicker = async (
  allowsMultipleSelection: boolean,
  selectionLimit = 0
): Promise<Asset[]> => {
  const picked = await TrimoEngine.pickMedia({
    videosOnly: false,
    multiple: allowsMultipleSelection,
    limit: selectionLimit,
    keepAccess: true,
    copyDirectory: mediaDir().uri,
  })
  return picked.map(fromGallery)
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
    return (await TrimoEngine.importMedia([...uris], mediaDir().uri)).map(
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
      .catch(reportAndReturn('media-import', null))
    if (!hasAudio) {
      discardPicked([video])
      if (hasAudio === null) {
        toast(strings.editor.audioImportFailed)
        return null
      }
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
  const videos = await TrimoEngine.pickMedia({
    videosOnly: true,
    multiple: allowsMultipleSelection,
    limit: 0,
    keepAccess,
    copyDirectory: new Directory(Paths.cache, 'ImagePicker').uri,
  })
  discardPicked(videos.filter((video) => video.durationUs < MIN_CLIP_US))
  return videos.filter((video) => video.durationUs >= MIN_CLIP_US)
}

export const discardPicked = (videos: readonly Pick<PickedVideo, 'uri'>[]) =>
  videos
    .filter((video) => video.uri.startsWith(Paths.cache.uri))
    .map((video) => new File(video.uri))
    .filter((file) => file.exists)
    .forEach((file) => file.delete())

export const pickAudio = () => busyWhile(launchAudioPicker)

const launchAudioPicker = async (): Promise<Asset | null> => {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'audio/*',
    copyToCacheDirectory: true,
  })
  const picked = result.assets?.[0]
  if (!picked) return null
  const asset = await importAudio(picked.uri, 'picker').catch(
    reportAndReturn('media-import', null)
  )
  if (!asset) toast(strings.editor.audioImportFailed)
  return asset
}

export const importAudio = async (
  source: string,
  origin: 'recording' | 'picker' = 'recording'
): Promise<Asset | null> => {
  const id = randomUUID()
  const uri = await moveIntoLibrary(source, id)
  const duration = await TrimoEngine.probeAudio(uri).catch(
    async (error: unknown) => {
      reportError(error, { area: 'media-import' })
      if (origin === 'recording') await keepRecording(new File(uri))
      return null
    }
  )
  if (duration === null) {
    if (origin === 'picker') new File(uri).delete()
    return null
  }
  const durationUs = Math.round(duration)
  if (durationUs < MIN_CLIP_US) {
    new File(uri).delete()
    return null
  }
  return { id, uri, kind: 'audio', durationUs, width: 0, height: 0 }
}

const keepRecording = (file: File) =>
  file.move(new File(libraryDir('recordings'), file.name))

export const importRecording = async (uri: string): Promise<Asset | null> => {
  const id = randomUUID()
  const source = new File(uri)
  const target = new File(mediaDir(), `${id}${source.extension}`)
  await source.move(target)
  const probe = await retryMedia(
    () => TrimoEngine.probeVideo(target.uri),
    recordingNotReady,
    [250, 500, 1000]
  ).catch(async (error: unknown) => {
    reportError(error, { area: 'media-import' })
    await keepRecording(target)
    throw error
  })
  if (probe.durationUs < MIN_CLIP_US) {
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
  const target = new File(mediaDir(), `${id}${source.extension}`)
  await source.move(target)
  return target.uri
}
