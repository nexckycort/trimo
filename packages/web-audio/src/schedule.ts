import type { EngineTimeline } from '@trimo/core'

export type AudioSpan = {
  uri: string
  inUs: number
  outUs: number
  speed: number
  start: number
  end: number
  gain: number
  fadeIn: number
  fadeOut: number
  crossIn: number
  crossOut: number
}

export const framesAt = (us: number, rate: number) =>
  Math.round((us / 1_000_000) * rate)

export const sourceFrame = (span: AudioSpan, frame: number, rate: number) =>
  framesAt(span.inUs, rate) + Math.round((frame - span.start) * span.speed)

export function audioSchedule(
  timeline: EngineTimeline,
  rate: number
): AudioSpan[] {
  const span = (
    clip: {
      uri: string
      startUs: number
      inUs: number
      outUs: number
      volume: number
    },
    speed = 1,
    fadeInUs = 0,
    fadeOutUs = 0,
    crossInUs = 0,
    crossOutUs = 0
  ): AudioSpan => {
    const endUs = clip.startUs + Math.round((clip.outUs - clip.inUs) / speed)
    const end = framesAt(Math.min(endUs, timeline.durationUs), rate)
    const start = framesAt(clip.startUs, rate)
    const edge = Math.min(framesAt(3_000, rate), Math.floor((end - start) / 2))
    return {
      uri: clip.uri,
      inUs: clip.inUs,
      outUs: clip.outUs,
      speed,
      start,
      end,
      gain: clip.volume,
      fadeIn: framesAt(fadeInUs, rate) || (crossInUs ? 0 : edge),
      fadeOut: framesAt(fadeOutUs, rate) || (crossOutUs ? 0 : edge),
      crossIn: framesAt(crossInUs, rate),
      crossOut: framesAt(crossOutUs, rate),
    }
  }

  return [
    ...timeline.segments.flatMap((clip, index) =>
      clip.kind === 'image'
        ? []
        : [
            span(
              clip,
              clip.speed,
              clip.fadeInUs,
              clip.fadeOutUs,
              timeline.segments[index - 1]?.transition?.durationUs,
              clip.transition?.durationUs
            ),
          ]
    ),
    ...timeline.audio.map((clip) =>
      span(clip, 1, clip.fadeInUs, clip.fadeOutUs)
    ),
    ...timeline.overlays
      .filter((clip) => clip.kind === 'video')
      .map((clip) => span(clip)),
  ]
    .filter((clip) => clip.gain > 0 && clip.end > clip.start)
    .sort((a, b) => a.start - b.start)
}

export function reuseLanes(
  previous: readonly AudioSpan[],
  next: readonly AudioSpan[],
  frame: number,
  rate: number,
  replaced: ReadonlySet<string>
) {
  const offset = (span: AudioSpan) =>
    framesAt(span.inUs, rate) - span.start * span.speed
  const playing = (span: AudioSpan) => span.start <= frame && frame < span.end
  const inherits = (old: AudioSpan, span: AudioSpan) =>
    old.end > frame &&
    old.uri === span.uri &&
    old.speed === span.speed &&
    Math.abs(offset(old) - offset(span)) <= 1 &&
    (old.start === span.start || (playing(old) && playing(span)))
  const kept = next.map(() => -1)
  const taken = new Set<number>()
  const order = next
    .map((span, index) => ({ span, index }))
    .filter(({ span }) => span.end > frame && !replaced.has(span.uri))
    .sort((a, b) => Number(playing(b.span)) - Number(playing(a.span)))
  order.forEach(({ span, index }) => {
    const match = previous.findIndex(
      (old, at) => !taken.has(at) && inherits(old, span)
    )
    if (match < 0) return
    taken.add(match)
    kept[index] = match
  })
  return kept
}
