import type { EngineDuck, EngineTimeline, VoiceProfile } from '@trimo/core'
import { duckPlan, type DuckPlan } from './cleanup/duck.ts'

export type SpanCleanup = {
  noiseReduction: number
  voiceProfile?: VoiceProfile
  enhance: boolean
  duck: DuckPlan | undefined
}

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
  cleanup?: SpanCleanup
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
      noiseReduction?: number
      enhanceVoice?: boolean
      voiceProfile?: VoiceProfile
      duck?: EngineDuck | null
    },
    speed = 1,
    fadeInUs = 0,
    fadeOutUs = 0,
    crossInUs = 0,
    crossOutUs = 0
  ): AudioSpan => {
    const endUs = clip.startUs + Math.round((clip.outUs - clip.inUs) / speed)
    const end = framesAt(Math.min(endUs, timeline.durationUs), rate)
    if (end > 0x7fffffff)
      throw new RangeError('Audio exceeds the PCM frame limit')
    const start = framesAt(clip.startUs, rate)
    const edge = Math.min(framesAt(3_000, rate), Math.floor((end - start) / 2))
    const noiseReduction = clip.noiseReduction ?? 0
    const enhance = clip.enhanceVoice === true
    const duck =
      clip.duck && clip.duck.ranges.length > 0
        ? duckPlan(clip.duck, rate)
        : undefined
    return {
      ...((noiseReduction > 0 || enhance || clip.voiceProfile || duck) && {
        cleanup: {
          noiseReduction,
          enhance,
          duck,
          ...(clip.voiceProfile && { voiceProfile: clip.voiceProfile }),
        },
      }),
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
      span(clip, clip.speed, clip.fadeInUs, clip.fadeOutUs)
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
