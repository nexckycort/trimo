import type { ANALYSIS_KINDS } from '@trimo/agent'
import { createLoudnessMeter } from '@trimo/core'
import { registerHevc } from '@trimo/web-engine'
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import { createOnsetDetector } from '@/editor/beats/onset'
import { forEachPcmBlock } from '@/media/pcm-blocks'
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
    await forEachPcmBlock(
      track,
      request.startUs,
      request.endUs,
      (block, channels, sampleRate, atUs) => {
        stats.add(block, channels, sampleRate, atUs)
        loudness?.add(block, atUs)
        onset?.add(block, channels, sampleRate, atUs)
      }
    )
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
