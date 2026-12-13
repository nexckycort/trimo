import { ALL_FORMATS, AudioSampleSink, BlobSource, Input } from 'mediabunny'
import { createOnsetDetector } from '@/editor/beats/onset'
import { createSignalStats } from './signal-stats'

export type MediaAnalysisRequest = {
  file: File
  startUs: number
  endUs: number
}
export type MediaAnalysisResult = Awaited<ReturnType<typeof analyze>>

const analyze = async (request: MediaAnalysisRequest) => {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(request.file),
  })
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track) return { audio: null }
    if (!(await track.canDecode()))
      throw new Error('The audio track cannot be decoded')
    const stats = createSignalStats()
    const onset = createOnsetDetector()
    let pcm = new Float32Array(0)
    for await (const sample of new AudioSampleSink(track).samples(
      request.startUs / 1e6,
      request.endUs / 1e6
    )) {
      using audio = sample
      const first = Math.max(
        0,
        Math.ceil(
          ((request.startUs - audio.microsecondTimestamp) * audio.sampleRate) /
            1e6
        )
      )
      const end = Math.min(
        audio.numberOfFrames,
        Math.ceil(
          ((request.endUs - audio.microsecondTimestamp) * audio.sampleRate) /
            1e6
        )
      )
      if (first >= end) continue
      const length = (end - first) * audio.numberOfChannels
      if (pcm.length < length) pcm = new Float32Array(length)
      const block = pcm.subarray(0, length)
      audio.copyTo(block, {
        format: 'f32',
        planeIndex: 0,
        frameOffset: first,
        frameCount: end - first,
      })
      const atUs = audio.microsecondTimestamp + (first * 1e6) / audio.sampleRate
      stats.add(block, audio.numberOfChannels, audio.sampleRate, atUs)
      onset.add(block, audio.numberOfChannels, audio.sampleRate, atUs)
    }
    return {
      audio: {
        ...stats.finish(),
        beatsUs: onset.beatsUs,
        sampleRate: track.sampleRate,
        channels: track.numberOfChannels,
      },
    }
  } finally {
    input.dispose()
  }
}

self.addEventListener(
  'message',
  ({ data }: MessageEvent<MediaAnalysisRequest>) => {
    void analyze(data).then(
      (result) => postMessage({ result }),
      (error: unknown) =>
        postMessage({
          error: error instanceof Error ? error.message : String(error),
        })
    )
  }
)
