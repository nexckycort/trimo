import {
  type Asset,
  CLIP_FRAMING,
  type EngineSegment,
  type EngineTimeline,
  NEUTRAL_ADJUSTMENTS,
} from '@trimo/core'

export const BLANK_SIZE = 64

export const withoutMissing = (
  timeline: EngineTimeline,
  missing: { uris: readonly string[]; blankUri: string }
): EngineTimeline => {
  if (missing.uris.length === 0 || !missing.blankUri) return timeline
  const gone = new Set(missing.uris)
  const canvas = timeline.canvas
  const blank = (segment: EngineSegment): EngineSegment => ({
    ...segment,
    ...CLIP_FRAMING,
    transform: {
      ...CLIP_FRAMING.transform,
      scale:
        Math.max(canvas.width, canvas.height) /
        Math.min(canvas.width, canvas.height),
    },
    uri: missing.blankUri,
    kind: 'image',
    width: BLANK_SIZE,
    height: BLANK_SIZE,
    volume: 0,
    noiseReduction: 0,
    enhanceVoice: false,
    filter: null,
    effect: null,
    stabilize: null,
    adjust: NEUTRAL_ADJUSTMENTS,
    lut: null,
    mask: null,
  })
  return {
    ...timeline,
    segments: timeline.segments.map((segment) =>
      gone.has(segment.uri) ? blank(segment) : segment
    ),
    overlays: timeline.overlays.filter((overlay) => !gone.has(overlay.uri)),
    audio: timeline.audio.filter((clip) => !gone.has(clip.uri)),
  }
}

export const unavailableAssets = (
  assets: Readonly<Record<string, Asset>>,
  missingUris: readonly string[],
  proxyUris: Readonly<Record<string, string>>
): Readonly<Record<string, true>> => {
  if (missingUris.length === 0) return NONE
  const gone = new Set(missingUris)
  return Object.fromEntries(
    Object.values(assets)
      .filter((asset) => gone.has(proxyUris[asset.id] ?? asset.uri))
      .map((asset) => [asset.id, true as const])
  )
}

const NONE: Readonly<Record<string, true>> = {}
