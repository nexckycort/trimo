import type { TextAnimationKind, TextOverlay } from './project.ts'

export const TEXT_SLIDE_DISTANCE = 0.1
export const TEXT_BOUNCE_HEIGHT = 0.15

export type TextAnimationState = {
  opacity: number
  dx: number
  dy: number
  scale: number
  revealFraction: number
}

type Animated = Pick<TextOverlay, 'startUs' | 'endUs' | 'animIn' | 'animOut'>

export const textAnimationWindows = (text: Animated) => {
  const lengthUs = Math.max(0, text.endUs - text.startUs)
  const inUs = text.animIn.kind === 'none' ? 0 : text.animIn.durationUs
  const outUs = text.animOut.kind === 'none' ? 0 : text.animOut.durationUs
  const fit = inUs + outUs > lengthUs ? lengthUs / (inUs + outUs) : 1
  return { inUs: inUs * fit, outUs: outUs * fit }
}

export const textAnimationState = (
  text: Animated,
  timeUs: number
): TextAnimationState => {
  const windows = textAnimationWindows(text)
  const entering = phaseState(
    text.animIn.kind,
    progress(timeUs - text.startUs, windows.inUs),
    1
  )
  const leaving = phaseState(
    text.animOut.kind,
    progress(text.endUs - timeUs, windows.outUs),
    -1
  )
  return {
    opacity: entering.opacity * leaving.opacity,
    dx: entering.dx + leaving.dx,
    dy: entering.dy + leaving.dy,
    scale: entering.scale * leaving.scale,
    revealFraction: Math.min(entering.revealFraction, leaving.revealFraction),
  }
}

export const revealedCharacters = (revealFraction: number, count: number) =>
  Math.min(count, Math.max(0, Math.floor(revealFraction * count)))

const progress = (elapsedUs: number, durationUs: number) =>
  durationUs <= 0 ? 1 : Math.min(1, Math.max(0, elapsedUs / durationUs))

const phaseState = (
  kind: TextAnimationKind,
  p: number,
  direction: 1 | -1
): TextAnimationState => {
  const state = { opacity: 1, dx: 0, dy: 0, scale: 1, revealFraction: 1 }
  if (kind === 'fade') return { ...state, opacity: p }
  if (kind === 'slideUp' || kind === 'slideDown') {
    const eased = 1 - (1 - p) ** 3
    const sign = kind === 'slideUp' ? direction : -direction
    return {
      ...state,
      opacity: eased,
      dy: sign * (1 - eased) * TEXT_SLIDE_DISTANCE,
    }
  }
  if (kind === 'pop')
    return {
      ...state,
      opacity: Math.min(1, p * 3),
      scale: Math.max(
        0.01,
        1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2
      ),
    }
  if (kind === 'typewriter') return { ...state, revealFraction: p }
  if (kind === 'bounce')
    return {
      ...state,
      opacity: Math.min(1, p * 4),
      dy: -(1 - bounceOut(p)) * TEXT_BOUNCE_HEIGHT,
    }
  return state
}

const bounceOut = (p: number) => {
  if (p < 1 / 2.75) return 7.5625 * p * p
  if (p < 2 / 2.75) return 7.5625 * (p - 1.5 / 2.75) ** 2 + 0.75
  if (p < 2.5 / 2.75) return 7.5625 * (p - 2.25 / 2.75) ** 2 + 0.9375
  return 7.5625 * (p - 2.625 / 2.75) ** 2 + 0.984375
}
