import type { ANALYSIS_KINDS } from '@trimo/agent'
import { createLoudnessMeter } from '@trimo/core'
import { registerHevc } from '@trimo/web-engine'
import { ALL_FORMATS, AudioSampleSink, BlobSource, Input } from 'mediabunny'
import { createOnsetDetector } from '@/editor/beats/onset'
import { analyzeShots } from './shot-analysis'
import { createSignalStats } from './signal-stats'

export type MediaAnalysisRequest = {
  file: File
  startUs: number
  endUs: number
  video: boolean
  kinds: readonly (typeof ANALYSIS_KINDS)[number][]
  silenceThresholdDbfs?: number
  minSilenceUs?: number
}
export type MediaAnalysisResult = Awaited<ReturnType<typeof analyze>>

const analyze = async (request: MediaAnalysisRequest) => {
  if (request.video) await registerHevc()
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(request.file),
  })
  try {
    const wants = new Set(request.kinds)
    const video =
      request.video && wants.has('shots')
        ? await input.getPrimaryVideoTrack()
        : null
    const shots =
      video && (await video.canDecode())
        ? await analyzeShots(video, request.startUs, request.endUs)
        : null
    const track = await input.getPrimaryAudioTrack()
    if (!track) return { audio: null, shots }
    if (!(await track.canDecode()))
      return { audio: null, shots, audioIssue: 'unsupported_codec' }
    const stats = createSignalStats(
      request.silenceThresholdDbfs,
      request.minSilenceUs
    )
    const loudness = wants.has('loudness')
      ? createLoudnessMeter(track.numberOfChannels, track.sampleRate)
      : null
    const onset = wants.has('beats') ? createOnsetDetector() : null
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
      loudness?.add(block, atUs)
      onset?.add(block, audio.numberOfChannels, audio.sampleRate, atUs)
    }
    const measured = stats.finish()
    const reading = loudness?.finish()
    return {
      shots,
      audio: {
        samples: measured.samples,
        ...(wants.has('levels') && {
          rmsDbfs: measured.rmsDbfs,
          samplePeakDbfs: measured.samplePeakDbfs,
        }),
        ...(wants.has('silences') && {
          silenceThresholdDbfs: measured.silenceThresholdDbfs,
          minSilenceUs: measured.minSilenceUs,
          silence: measured.silence,
        }),
        ...(reading && {
          integratedLufs: rounded(reading.integratedLufs),
          loudnessRangeLu: rounded(reading.loudnessRangeLu),
          truePeakDbtp: rounded(reading.truePeakDbtp),
        }),
        ...(onset && { beatsUs: onset.beatsUs }),
        sampleRate: track.sampleRate,
        channels: track.numberOfChannels,
      },
    }
  } finally {
    input.dispose()
  }
}

const rounded = (value: number | null) =>
  value === null ? null : Math.round(value * 100) / 100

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
