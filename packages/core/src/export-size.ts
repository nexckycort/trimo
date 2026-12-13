export const BYTES_PER_MEGABYTE = 1_000_000
export const MIN_VIDEO_BITRATE = 250_000
export const CONTAINER_MARGIN = 0.95

export const SIZE_LIMIT_PRESETS_MEGABYTES: readonly number[] = [10, 25, 50]
export const MIN_SIZE_LIMIT_MEGABYTES = 0.25
export const MAX_SIZE_LIMIT_MEGABYTES = 4096

const US_PER_SECOND = 1_000_000
const FIXED_OVERHEAD_BYTES = 16_384
const SAMPLE_ENTRY_BYTES = 28
const AUDIO_PACKETS_PER_SECOND = 47
const LOW_AUDIO_BITRATE = 64_000
const AUDIO_SHARE_LIMIT = 0.3

export type SizeBudget = {
  videoBitrate: number
  audioBitrate: number
  fits: boolean
}

export const containerOverheadBytes = (durationUs: number, fps: number) => {
  const seconds = durationUs / US_PER_SECOND
  return Math.round(
    FIXED_OVERHEAD_BYTES +
      SAMPLE_ENTRY_BYTES * seconds * (fps + AUDIO_PACKETS_PER_SECOND)
  )
}

export const sizeBudget = (input: {
  limitBytes: number
  durationUs: number
  fps: number
  audioBitrate: number
}): SizeBudget => {
  const seconds = Math.max(input.durationUs, 1) / US_PER_SECOND
  const payloadBytes =
    input.limitBytes * CONTAINER_MARGIN -
    containerOverheadBytes(input.durationUs, input.fps)
  const bitrate = Math.max(0, (payloadBytes * 8) / seconds)
  const audioBitrate =
    input.audioBitrate > bitrate * AUDIO_SHARE_LIMIT
      ? Math.min(input.audioBitrate, LOW_AUDIO_BITRATE)
      : input.audioBitrate
  const video = Math.floor(bitrate - audioBitrate)
  return {
    videoBitrate: Math.max(MIN_VIDEO_BITRATE, video),
    audioBitrate,
    fits: video >= MIN_VIDEO_BITRATE,
  }
}

export const minimumSizeBytes = (durationUs: number, fps: number) =>
  Math.ceil(
    (((MIN_VIDEO_BITRATE + LOW_AUDIO_BITRATE) * durationUs) /
      US_PER_SECOND /
      8 +
      containerOverheadBytes(durationUs, fps)) /
      CONTAINER_MARGIN
  )

export const megabytesToBytes = (megabytes: number) =>
  Math.round(megabytes * BYTES_PER_MEGABYTE)

export const WAV_SAMPLE_RATE = 48_000
export const WAV_CHANNELS = 2
const WAV_HEADER_BYTES = 44

export const wavBytes = (durationUs: number) =>
  WAV_HEADER_BYTES +
  Math.max(1, Math.round((durationUs / US_PER_SECOND) * WAV_SAMPLE_RATE)) *
    WAV_CHANNELS *
    2
