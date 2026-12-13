import {
  BYTES_PER_MEGABYTE,
  CONTAINER_MARGIN,
  MIN_VIDEO_BITRATE,
} from './export-size.ts'
import {
  AUDIO_BITRATE,
  type ExportCodec,
  type ExportOptions,
} from './export.ts'

export { BYTES_PER_MEGABYTE, MIN_VIDEO_BITRATE }

export type CompressPreset = 'whatsapp' | 'email' | 'high' | 'size'

export const COMPRESS_PRESETS: readonly CompressPreset[] = [
  'whatsapp',
  'email',
  'high',
  'size',
]

export type CompressSource = {
  durationUs: number
  width: number
  height: number
  bytes: number
}

export type CompressTarget = {
  preset: CompressPreset
  megabytes: number
  hevc: boolean
  maxFrameRate: number
}

export type CompressPlan = {
  options: ExportOptions
  estimatedBytes: number
  fitsTarget: boolean
  keepsOriginal: boolean
}

export const EMAIL_MEGABYTES = 25
export const MIN_TARGET_MEGABYTES = 1

export const compressPlan = (
  source: CompressSource,
  target: CompressTarget
): CompressPlan => {
  const codec: ExportCodec =
    target.hevc && target.preset !== 'whatsapp' ? 'hevc' : 'h264'
  const factor = codec === 'hevc' ? HEVC_FACTOR : 1
  const fps = target.preset === 'high' && target.maxFrameRate >= 50 ? 60 : 30
  const durationS = Math.max(source.durationUs, 1) / 1_000_000
  const videoBitrate = Math.round(
    Math.max(
      MIN_VIDEO_BITRATE,
      Math.min(
        wantedBitrate(target, factor, fps, durationS),
        sourceBitrateCap(source, durationS)
      )
    )
  )
  const size = outputSize(
    source,
    shortSideFor(target.preset, videoBitrate, factor)
  )
  const estimatedBytes = Math.round(
    ((videoBitrate + AUDIO_BITRATE) * durationS) / 8
  )
  const limitBytes = targetBytes(target)
  return {
    options: {
      ...size,
      fps,
      videoBitrate,
      audioBitrate: AUDIO_BITRATE,
      videoCodec: codec,
      audioOnly: false,
    },
    estimatedBytes,
    fitsTarget: limitBytes === null || estimatedBytes <= limitBytes,
    keepsOriginal: source.bytes > 0 && estimatedBytes >= source.bytes,
  }
}

const HEVC_FACTOR = 0.6
const SOURCE_CAP = 0.9
const WHATSAPP = { shortSide: 720, videoBitrate: 2_000_000 }
const HIGH = { shortSide: 1080, videoBitrate: 8_000_000 }
const HIGH_FRAME_RATE_FACTOR = 1.5
const SHORT_SIDES = [
  { shortSide: 1080, minBitrate: 5_000_000 },
  { shortSide: 720, minBitrate: 2_500_000 },
  { shortSide: 480, minBitrate: 800_000 },
  { shortSide: 360, minBitrate: 0 },
]

const targetBytes = (target: CompressTarget) => {
  if (target.preset === 'email') return EMAIL_MEGABYTES * BYTES_PER_MEGABYTE
  if (target.preset === 'size')
    return Math.max(MIN_TARGET_MEGABYTES, target.megabytes) * BYTES_PER_MEGABYTE
  return null
}

const wantedBitrate = (
  target: CompressTarget,
  factor: number,
  fps: number,
  durationS: number
) => {
  if (target.preset === 'whatsapp') return WHATSAPP.videoBitrate
  if (target.preset === 'high')
    return HIGH.videoBitrate * factor * (fps > 30 ? HIGH_FRAME_RATE_FACTOR : 1)
  const bytes = targetBytes(target) ?? 0
  return (bytes * 8 * CONTAINER_MARGIN) / durationS - AUDIO_BITRATE
}

const sourceBitrateCap = (source: CompressSource, durationS: number) =>
  source.bytes > 0
    ? ((source.bytes * 8) / durationS - AUDIO_BITRATE) * SOURCE_CAP
    : Infinity

const shortSideFor = (
  preset: CompressPreset,
  videoBitrate: number,
  factor: number
) => {
  if (preset === 'whatsapp') return WHATSAPP.shortSide
  if (preset === 'high') return HIGH.shortSide
  return (
    SHORT_SIDES.find((side) => videoBitrate >= side.minBitrate * factor)
      ?.shortSide ?? 360
  )
}

const outputSize = (source: CompressSource, shortSide: number) => {
  const sourceShortSide = Math.min(source.width, source.height)
  if (sourceShortSide <= 0) return { width: shortSide, height: shortSide }
  const scale = Math.min(1, shortSide / sourceShortSide)
  return {
    width: even(source.width * scale),
    height: even(source.height * scale),
  }
}

const even = (value: number) => Math.max(2, Math.round(value / 2) * 2)
