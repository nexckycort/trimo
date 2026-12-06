import {
  type EngineText,
  revealedCharacters,
  TEXT_BOUNCE_HEIGHT,
  TEXT_SLIDE_DISTANCE,
  type TextAnimationKind,
  textAnimationWindows,
  writeTextPlacementAt,
} from '@trimo/core'

export type Placement = {
  x: number
  y: number
  size: number
  scale: number
  opacity: number
  revealFraction: number
}

export type Timing = {
  startUs: number
  endUs: number
  inUs: number
  outUs: number
  maxSize: number
  typewriter: boolean
}

export const createPlacement = (): Placement => ({
  x: 0,
  y: 0,
  size: 0,
  scale: 1,
  opacity: 1,
  revealFraction: 1,
})

export const timingOf = (text: EngineText): Timing => {
  const windows = textAnimationWindows(text)
  return {
    startUs: text.startUs,
    endUs: text.endUs,
    inUs: windows.inUs,
    outUs: windows.outUs,
    maxSize: maxSizeOf(text),
    typewriter:
      text.animIn.kind === 'typewriter' || text.animOut.kind === 'typewriter',
  }
}

export const maxSizeOf = (text: EngineText) =>
  text.keyframes.length === 0
    ? text.size
    : text.keyframes.reduce((max, keyframe) => Math.max(max, keyframe.size), 0)

export const isMoving = (text: EngineText, timing: Timing, timeUs: number) =>
  text.keyframes.length > 1 ||
  timeUs - timing.startUs < timing.inUs ||
  timing.endUs - timeUs < timing.outUs

export const place = (
  out: Placement,
  text: EngineText,
  timing: Timing,
  timeUs: number
) => {
  out.opacity = 1
  writeTextPlacementAt(text, timeUs, out)
  out.scale = out.size / timing.maxSize
  out.revealFraction = 1
  animate(
    out,
    text.animIn.kind,
    progress(timeUs - timing.startUs, timing.inUs),
    1
  )
  animate(
    out,
    text.animOut.kind,
    progress(timing.endUs - timeUs, timing.outUs),
    -1
  )
  return out
}

export const revealed = (placement: Placement, count: number) =>
  revealedCharacters(placement.revealFraction, count)

const progress = (elapsedUs: number, durationUs: number) =>
  durationUs <= 0 ? 1 : Math.min(1, Math.max(0, elapsedUs / durationUs))

const animate = (
  out: Placement,
  kind: TextAnimationKind,
  p: number,
  direction: 1 | -1
) => {
  if (kind === 'fade') out.opacity *= p
  if (kind === 'slideUp' || kind === 'slideDown') {
    const eased = 1 - (1 - p) ** 3
    const sign = kind === 'slideUp' ? direction : -direction
    out.opacity *= eased
    out.y += sign * (1 - eased) * TEXT_SLIDE_DISTANCE
  }
  if (kind === 'pop') {
    out.opacity *= Math.min(1, p * 3)
    out.scale *= Math.max(
      0.01,
      1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2
    )
  }
  if (kind === 'typewriter')
    out.revealFraction = Math.min(out.revealFraction, p)
  if (kind === 'bounce') {
    out.opacity *= Math.min(1, p * 4)
    out.y -= (1 - bounceOut(p)) * TEXT_BOUNCE_HEIGHT
  }
}

const bounceOut = (p: number) => {
  if (p < 1 / 2.75) return 7.5625 * p * p
  if (p < 2 / 2.75) return 7.5625 * (p - 1.5 / 2.75) ** 2 + 0.75
  if (p < 2.5 / 2.75) return 7.5625 * (p - 2.25 / 2.75) ** 2 + 0.9375
  return 7.5625 * (p - 2.625 / 2.75) ** 2 + 0.984375
}
