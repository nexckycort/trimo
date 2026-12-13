import {
  AUDIO_BITRATE,
  type EngineTimeline,
  type ExportCodec,
  EXPORT_FORMATS,
  LOUDNESS_TARGETS,
  SUBTITLE_FORMATS,
} from '@trimo/core'
import { Option, Schema } from 'effect'
import { readPreference, writePreference } from '@/settings/preferences-storage'
import { readFile } from '@/storage/opfs'
import { isEncoderSupported } from './encoder-support'

export const CODECS: readonly ExportCodec[] = ['h264', 'hevc']

const PREFERENCE_KEY = 'trimo.export.v1'
const Preference = Schema.Struct({
  shortSide: Schema.optionalKey(Schema.Finite),
  fps: Schema.optionalKey(Schema.Finite),
  codec: Schema.optionalKey(Schema.Literals(CODECS)),
  quality: Schema.optionalKey(
    Schema.Literals(['smaller', 'recommended', 'higher'])
  ),
  audioOnly: Schema.optionalKey(Schema.Boolean),
  format: Schema.optionalKey(Schema.Literals(EXPORT_FORMATS)),
  audioContainer: Schema.optionalKey(Schema.Literals(['m4a', 'wav'])),
  loudness: Schema.optionalKey(Schema.Literals(LOUDNESS_TARGETS)),
  sizeLimitMegabytes: Schema.optionalKey(Schema.NullOr(Schema.Finite)),
  subtitles: Schema.optionalKey(
    Schema.Array(Schema.Literals(SUBTITLE_FORMATS))
  ),
  gifWidth: Schema.optionalKey(Schema.Finite),
  gifFps: Schema.optionalKey(Schema.Finite),
})
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Preference))

export const loadExportPreference = (): typeof Preference.Type =>
  Option.getOrElse(decode(readPreference(PREFERENCE_KEY)), () => ({}))

export const saveExportPreference = (preference: typeof Preference.Type) =>
  writePreference(PREFERENCE_KEY, JSON.stringify(preference))

export async function originalSources(timeline: EngineTimeline) {
  const uris = new Set([
    ...[...timeline.segments, ...timeline.audio, ...timeline.overlays].map(
      (item) => item.uri
    ),
    ...timeline.overlays.flatMap((overlay) => overlay.cutout?.uri ?? []),
  ])
  return Object.fromEntries(
    await Promise.all(
      [...uris].map(async (uri) => {
        const file = await readFile(uri)
        if (!file) throw new Error(`Missing media ${uri}`)
        return [uri, file] as const
      })
    )
  )
}

export async function sourceFrameRate(timeline: EngineTimeline) {
  const uris = new Set(
    [...timeline.segments, ...timeline.overlays]
      .filter((item) => item.kind === 'video')
      .map((item) => item.uri)
  )
  if (uris.size === 0) return 0
  return Math.max(...(await Promise.all([...uris].map(frameRateOf))))
}

const frameRates = new Map<string, Promise<number>>()

const frameRateOf = (uri: string) => {
  const cached = frameRates.get(uri)
  if (cached) return cached
  const rate = measureFrameRate(uri)
  frameRates.set(uri, rate)
  rate.catch(() => frameRates.delete(uri))
  return rate
}

const measureFrameRate = async (uri: string) => {
  const [{ ALL_FORMATS, BlobSource, Input }, file] = await Promise.all([
    import('mediabunny'),
    readFile(uri),
  ])
  if (!file) return 0
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  })
  return input
    .getPrimaryVideoTrack()
    .then(
      async (video) =>
        (await video?.computePacketStats(50))?.averagePacketRate ?? 0
    )
    .finally(() => input.dispose())
}

export async function supportsVideo(
  codec: ExportCodec,
  width: number,
  height: number,
  framerate: number,
  bitrate: number
) {
  if (typeof VideoEncoder === 'undefined') return false
  const large = width * height > 1920 * 1088
  const config = {
    codec:
      codec === 'h264'
        ? `avc1.6400${large ? '34' : '2a'}`
        : `hev1.1.6.L${large ? 153 : 123}.B0`,
    width,
    height,
    framerate,
    bitrate,
  }
  const results = await Promise.all(
    (['prefer-hardware', 'no-preference'] as const).map(
      (hardwareAcceleration) =>
        isEncoderSupported({
          kind: 'video',
          config: { ...config, hardwareAcceleration },
        })
    )
  )
  return results.some(Boolean)
}

export async function supportedAudio() {
  if (typeof AudioEncoder === 'undefined') return null
  const config = {
    sampleRate: 48_000,
    numberOfChannels: 2,
    bitrate: AUDIO_BITRATE,
  }
  const supports = (codec: string) =>
    isEncoderSupported({ kind: 'audio', config: { ...config, codec } })
  if (await supports('mp4a.40.2')) return 'aac'
  return (await supports('opus')) ? 'opus' : null
}
