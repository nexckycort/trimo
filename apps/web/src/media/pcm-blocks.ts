import { AudioSampleSink, type InputAudioTrack } from 'mediabunny'
import { alignSample } from '@/editor/captions/resample'

export const readPcmBlocks = async (
  track: InputAudioTrack,
  startS: number,
  endS: number,
  sink: (block: Float32Array) => void,
  progress?: (fraction: number) => void
) => {
  const channels = track.numberOfChannels
  const sampleRate = track.sampleRate
  const zeros = new Float32Array(4096 * channels)
  const pad = (frames: number) => {
    for (let i = 0; i < frames; i += 4096)
      sink(zeros.subarray(0, Math.min(4096, frames - i) * channels))
  }
  let cursorS = startS
  let pcm = new Float32Array(0)
  for await (const sample of new AudioSampleSink(track).samples(startS, endS)) {
    using audio = sample
    if (audio.numberOfChannels !== channels || audio.sampleRate !== sampleRate)
      throw new Error('Audio format changed during analysis')
    const span = alignSample(
      {
        timestampS: audio.timestamp,
        frames: audio.numberOfFrames,
        rate: sampleRate,
      },
      cursorS,
      endS
    )
    pad(span.silence)
    if (span.take > 0) {
      const size = span.take * channels
      if (pcm.length < size) pcm = new Float32Array(size)
      const block = pcm.subarray(0, size)
      audio.copyTo(block, {
        format: 'f32',
        planeIndex: 0,
        frameOffset: span.skip,
        frameCount: span.take,
      })
      sink(block)
    }
    cursorS = span.nextCursorS
    progress?.((cursorS - startS) / (endS - startS))
  }
  pad(Math.round((endS - cursorS) * sampleRate))
}
