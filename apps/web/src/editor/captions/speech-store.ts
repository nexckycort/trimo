import {
  type CaptionSegment,
  type CaptionSource,
  decodeSpeechRuns,
  encodeSpeechRuns,
  recognizeSpeech,
  speechFileName,
} from '@trimo/core'
import { PROXIES_DIR } from '@/projects/project-storage'
import { readText, writeText } from '@/storage/opfs'
import { editorStore } from '../editor-store'
import {
  type CaptionLanguage,
  WHISPER_MODEL,
  type WhisperDevice,
} from './whisper-protocol'

type StoredSource = Omit<CaptionSource, 'clipId'> & { file: File }

export const recognizeStoredSpeech = (request: {
  sources: StoredSource[]
  device: WhisperDevice
  language: CaptionLanguage
  fresh?: boolean
  listen: (sources: StoredSource[]) => Promise<CaptionSegment[] | null>
}) => {
  const assets = Object.values(editorStore.state.history.present.assets)
  const speechPath = (source: StoredSource) => {
    const asset = assets.find((candidate) => candidate.uri === source.uri)
    return asset ? `${PROXIES_DIR}/${speechFileName(asset.id)}` : null
  }
  return recognizeSpeech({
    sources: request.sources,
    settings: JSON.stringify([WHISPER_MODEL, request.device, request.language]),
    fresh: request.fresh ?? false,
    load: async (source) => {
      const path = speechPath(source)
      const json = path && (await readText(path).catch(() => null))
      return json ? decodeSpeechRuns(json, mediaIdentity(source.file)) : []
    },
    save: (source, runs) => {
      const path = speechPath(source)
      if (!path) return
      void writeText(
        path,
        encodeSpeechRuns(mediaIdentity(source.file), runs)
      ).catch(() => null)
    },
    listen: request.listen,
  })
}

const mediaIdentity = (file: File) =>
  JSON.stringify([file.size, file.lastModified])
