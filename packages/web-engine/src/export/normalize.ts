import { afterGain, type EngineTimeline, type LoudnessPlan } from '@trimo/core'
import { createOfflineMix, normalizationGain } from '@trimo/web-audio/offline'
import type { ExportLoudness, ExportSources } from './protocol.ts'

export type MixWindow = { firstFrame: number; frames: number; rate: number }

export async function measureGain(
  timeline: EngineTimeline,
  sources: ExportSources,
  window: MixWindow,
  plan: LoudnessPlan,
  signal: AbortSignal
) {
  const mix = createOfflineMix(timeline, sources, window.rate, signal)
  try {
    const result = await normalizationGain(
      (start, left, right) => mix.read(window.firstFrame + start, left, right),
      window.frames,
      window.rate,
      plan,
      signal
    )
    const loudness: ExportLoudness = {
      gainDb: result.gainDb,
      before: result.measured,
      after: afterGain(result.measured, result.gainDb),
    }
    return { gain: result.gain, loudness }
  } finally {
    mix.close()
  }
}
