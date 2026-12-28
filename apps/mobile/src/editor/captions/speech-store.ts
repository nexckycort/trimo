import {
  type Asset,
  type CaptionSource,
  decodeSpeechRuns,
  encodeSpeechRuns,
  isGalleryUri,
  recognizeSpeech,
  speechFileName,
} from '@trimo/core'
import { File } from 'expo-file-system'
import { Platform } from 'react-native'
import { TrimoEngine } from 'trimo-engine'
import { proxiesDir } from '@/lib/library'
import { useEditor } from '../editor-store'
import { integerSegments } from '../transcript/transcript-words'
import { speechSettings, type SpeechUse } from './speech-settings'

export const recognizeStoredSpeech = async (
  sources: readonly Omit<CaptionSource, 'clipId'>[],
  locale: string,
  use: SpeechUse,
  fresh = false
) => {
  const uris = new Set(sources.map((source) => source.uri))
  const stored = new Map(
    Object.values(useEditor.getState().history.present.assets)
      .filter((asset) => uris.has(asset.uri))
      .map((asset) => [
        asset.uri,
        {
          file: new File(proxiesDir(), speechFileName(asset.id)),
          media: mediaIdentity(asset),
        },
      ])
  )
  const segments = await recognizeSpeech({
    sources,
    settings: speechSettings(Platform, locale, use),
    load: async (source) => {
      const entry = stored.get(source.uri)
      if (fresh || !entry?.file.exists) return []
      const json = await entry.file.text().catch(() => '')
      return decodeSpeechRuns(json, entry.media)
    },
    save: (source, runs) => {
      const entry = stored.get(source.uri)
      void entry?.file
        .write(encodeSpeechRuns(entry.media, runs))
        .catch(() => null)
    },
    listen: async (missing) =>
      integerSegments(
        await TrimoEngine.transcribe(missing, locale, {
          exactWordEnds: use === 'transcript',
        })
      ),
  })
  return segments ?? []
}

const mediaIdentity = (asset: Asset) => {
  if (isGalleryUri(asset.uri))
    return JSON.stringify([asset.uri, asset.durationUs])
  const source = new File(asset.uri)
  return JSON.stringify([
    source.size,
    source.modificationTime,
    asset.durationUs,
  ])
}
