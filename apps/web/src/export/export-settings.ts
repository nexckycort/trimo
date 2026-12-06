import {
  AUDIO_BITRATE,
  type EngineTimeline,
  type ExportCodec,
} from '@trimo/core'
import { Option, Schema } from 'effect'
import { readPreference, writePreference } from '@/settings/preferences-storage'
import { readFile } from '@/storage/opfs'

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
  const { ALL_FORMATS, BlobSource, Input } = await import('mediabunny')
  const rates = await Promise.all(
    [...uris].map(async (uri) => {
      const file = await readFile(uri)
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
    })
  )
  return Math.max(...rates)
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
        VideoEncoder.isConfigSupported({
          ...config,
          hardwareAcceleration,
        }).then(
          (result) => result.supported === true,
          () => false
        )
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
    AudioEncoder.isConfigSupported({ ...config, codec }).then(
      (result) => result.supported,
      () => false
    )
  if (await supports('mp4a.40.2')) return 'aac'
  return (await supports('opus')) ? 'opus' : null
}
