import type { ExportOptions } from '@trimo/core'

const US_PER_SECOND = 1_000_000
const WITHIN_THE_MICROSECOND = 0.999

export const frameTimeUs = (index: number, fps: number) =>
  Math.round((index * US_PER_SECOND) / fps)

export const sampleSeconds = (sourceUs: number) =>
  (sourceUs + WITHIN_THE_MICROSECOND) / US_PER_SECOND

export const frameCount = (durationUs: number, fps: number) =>
  Math.max(0, Math.ceil(((durationUs - 0.5) * fps) / US_PER_SECOND))

export const frameTiming = (index: number, fps: number, durationUs: number) => {
  const timestamp = frameTimeUs(index, fps)
  return {
    timestamp,
    duration: Math.min(durationUs, frameTimeUs(index + 1, fps)) - timestamp,
  }
}

export const exportProgress = (timeUs: number, durationUs: number) =>
  Math.max(0, Math.min(1, timeUs / durationUs))

export const resolveOptions = (options: ExportOptions) => {
  const {
    audioOnly,
    audioBitrate,
    width,
    height,
    fps,
    videoBitrate,
    videoCodec,
  } = options
  if (!Number.isSafeInteger(audioBitrate) || audioBitrate <= 0)
    throw new RangeError('Invalid export audio bitrate')
  if (audioOnly)
    return {
      audioOnly,
      audioBitrate,
      container: options.audioContainer ?? 'm4a',
    }
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    width % 2 !== 0 ||
    height % 2 !== 0 ||
    !Number.isFinite(fps) ||
    fps <= 0 ||
    fps > 120 ||
    !Number.isSafeInteger(videoBitrate) ||
    videoBitrate <= 0
  )
    throw new RangeError('Invalid export video settings')

  const is4k = width * height > 1920 * 1088
  const codec: 'avc' | 'hevc' = videoCodec === 'h264' ? 'avc' : 'hevc'
  const level = is4k ? '34' : '2a'
  const codecString =
    codec === 'avc' ? `avc1.6400${level}` : `hev1.1.6.L${is4k ? 153 : 123}.B0`
  return {
    audioOnly,
    audioBitrate,
    gif: options.gif === true,
    codec,
    video: {
      width,
      height,
      framerate: fps,
      bitrate: videoBitrate,
      codec: codecString,
    },
  }
}
