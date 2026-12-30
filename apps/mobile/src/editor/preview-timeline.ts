import type { EngineSegment, EngineTimeline } from '@trimo/core'

export const previewTimeline = (timeline: EngineTimeline) => {
  if (
    timeline.segments.length < 2 ||
    timeline.segments.some((part) => part.transition)
  )
    return timeline

  const segments: EngineSegment[] = []
  for (const part of timeline.segments) {
    const previous = segments.at(-1)
    if (previous && continuesSource(previous, part)) {
      segments[segments.length - 1] = { ...previous, outUs: part.outUs }
      continue
    }
    segments.push(part)
  }
  return segments.length === timeline.segments.length
    ? timeline
    : { ...timeline, segments }
}

const continuesSource = (a: EngineSegment, b: EngineSegment) =>
  a.outUs === b.inUs &&
  a.uri === b.uri &&
  a.sourceDurationUs === b.sourceDurationUs &&
  a.startUs + a.outUs - a.inUs === b.startUs &&
  plainVideo(a) &&
  plainVideo(b) &&
  a.volume === b.volume &&
  a.width === b.width &&
  a.height === b.height &&
  a.filter === b.filter &&
  a.adjust === b.adjust &&
  a.lut === b.lut &&
  a.transform === b.transform &&
  a.crop === b.crop &&
  a.flipX === b.flipX &&
  a.flipY === b.flipY

const plainVideo = (part: EngineSegment) =>
  part.kind === 'video' &&
  part.speed === 1 &&
  !part.noiseReduction &&
  !part.enhanceVoice &&
  !part.voiceProfile &&
  !part.fadeInUs &&
  !part.fadeOutUs &&
  !part.effect &&
  !part.stabilize &&
  !part.mask &&
  !part.keyframes.length
