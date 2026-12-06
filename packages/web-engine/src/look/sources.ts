import type { EngineTimeline } from '@trimo/core'

export const lutUrisOf = (timeline: Pick<EngineTimeline, 'segments'>) =>
  new Set(
    timeline.segments.flatMap((segment) =>
      segment.lut?.intensity ? [segment.lut.uri] : []
    )
  )

export const isStoredLut = (uri: string) => /^luts\/[^/]+$/.test(uri)
