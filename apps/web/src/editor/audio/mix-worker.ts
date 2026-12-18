import { createLoudRegions, type EngineTimeline } from '@trimo/core'
import { meterMix, createOfflineMix, framesAt } from '@trimo/web-engine/audio'
import { type MixCheck, MIX_RATE } from './mix-measure'

export type MixRequest = {
  timeline: EngineTimeline
  sources: Record<string, Blob>
}

export type MixResponse =
  | { progress: number }
  | { result: MixCheck }
  | { failed: true }

const post = (message: MixResponse) => self.postMessage(message, [])

self.addEventListener('message', ({ data }: MessageEvent<MixRequest>) => {
  void checkMix(data, (progress) => post({ progress })).then(
    (result) => post({ result }),
    () => post({ failed: true })
  )
})

async function checkMix(
  { timeline, sources }: MixRequest,
  onProgress: (progress: number) => void
) {
  const mix = createOfflineMix(
    timeline,
    sources,
    MIX_RATE,
    new AbortController().signal
  )
  try {
    const regions = createLoudRegions(MIX_RATE)
    const frames = framesAt(timeline.durationUs, MIX_RATE)
    const reading = await meterMix(mix.read.bind(mix), frames, MIX_RATE, {
      onMomentary: regions.add.bind(regions),
      onProgress,
    })
    return { ...reading, loudRegions: regions.finish() }
  } finally {
    mix.close()
  }
}
