import {
  type AudioEncodingConfig,
  AudioSample,
  AudioSampleSink,
  type AudioSampleSource,
  canEncodeAudio,
  type InputAudioTrack,
} from 'mediabunny'
import type { MediaRange } from '../derived/plan.ts'

const SEEK_PREROLL_SECONDS = 0.08

export const reverseAudioInput = async (
  track: InputAudioTrack,
  range: Omit<MediaRange, 'assetId'>,
  signal: AbortSignal
) => {
  const sink = new AudioSampleSink(track)
  for await (const sample of sink.samples(range.inUs / 1_000_000)) {
    using chunk = sample
    signal.throwIfAborted()
    const format = {
      sampleRate: chunk.sampleRate,
      numberOfChannels: chunk.numberOfChannels,
    }
    return { sink, ...format, config: await audioConfig(format) }
  }
  return null
}

const audioConfig = async (
  format: Pick<AudioSample, 'sampleRate' | 'numberOfChannels'>
): Promise<AudioEncodingConfig> => {
  const bitrate = 128_000
  if (await canEncodeAudio('aac', { ...format, bitrate }))
    return { codec: 'aac', bitrate }
  const opus = {
    sampleRate: 48_000,
    numberOfChannels: Math.min(2, format.numberOfChannels),
  }
  if (!(await canEncodeAudio('opus', { ...opus, bitrate })))
    throw new Error('No supported encoder for reversed audio')
  return {
    codec: 'opus',
    bitrate,
    transform: opus,
  }
}

export async function reverseAudio(
  input: NonNullable<Awaited<ReturnType<typeof reverseAudioInput>>>,
  target: AudioSampleSource,
  range: Omit<MediaRange, 'assetId'>,
  signal: AbortSignal,
  report: (progress: number) => void
) {
  const rate = input.sampleRate
  const channels = input.numberOfChannels
  const start = Math.round((range.inUs * rate) / 1_000_000)
  const end = Math.round((range.outUs * rate) / 1_000_000)
  for (let right = end; right > start;) {
    signal.throwIfAborted()
    const left = Math.max(start, right - rate)
    const pcm = new Float32Array((right - left) * channels)
    // oxlint-disable-next-line eslint/no-await-in-loop -- Decode one PCM window at a time.
    for await (const sample of input.sink.samples(
      left / rate - SEEK_PREROLL_SECONDS,
      right / rate
    )) {
      using chunk = sample
      signal.throwIfAborted()
      const offset = Math.round(chunk.timestamp * rate)
      const from = Math.max(left, offset)
      const to = Math.min(right, offset + chunk.numberOfFrames)
      if (to <= from) continue
      const count = (to - from) * channels
      chunk.copyTo(
        pcm.subarray(
          (from - left) * channels,
          (from - left) * channels + count
        ),
        {
          format: 'f32',
          planeIndex: 0,
          frameOffset: from - offset,
          frameCount: to - from,
        }
      )
    }
    for (let a = 0, b = right - left - 1; a < b; a++, b--) {
      for (let channel = 0; channel < channels; channel++) {
        const first = a * channels + channel
        const last = b * channels + channel
        const sample = pcm[first]!
        pcm[first] = pcm[last]!
        pcm[last] = sample
      }
    }
    using reversed = new AudioSample({
      format: 'f32',
      data: pcm,
      sampleRate: rate,
      numberOfChannels: channels,
      timestamp: (end - right) / rate,
    })
    // oxlint-disable-next-line eslint/no-await-in-loop -- The encoder applies backpressure in presentation order.
    await target.add(reversed)
    right = left
    report((end - right) / (end - start))
  }
}
