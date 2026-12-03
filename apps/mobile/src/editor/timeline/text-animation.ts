import {
  TEXT_BOUNCE_HEIGHT,
  TEXT_SLIDE_DISTANCE,
  type TextAnimation,
  type TextAnimationKind,
  type TextAnimationState,
  type TextOverlay,
} from '@trimo/core'

type Animated = Pick<TextOverlay, 'startUs' | 'endUs' | 'animIn' | 'animOut'>

const activeUs = (animation: TextAnimation) => {
  'worklet'
  return animation.kind === 'none' ? 0 : animation.durationUs
}

const fitOf = (text: Animated) => {
  'worklet'
  const totalUs = activeUs(text.animIn) + activeUs(text.animOut)
  const lengthUs = Math.max(0, text.endUs - text.startUs)
  return totalUs > lengthUs ? lengthUs / totalUs : 1
}

export const animationInUs = (text: Animated) => {
  'worklet'
  return activeUs(text.animIn) * fitOf(text)
}

export const animationOutUs = (text: Animated) => {
  'worklet'
  return activeUs(text.animOut) * fitOf(text)
}

export const animationWindowsUs = (text: Animated) => {
  'worklet'
  return { inUs: animationInUs(text), outUs: animationOutUs(text) }
}

const progress = (elapsedUs: number, durationUs: number) => {
  'worklet'
  return durationUs <= 0 ? 1 : Math.min(1, Math.max(0, elapsedUs / durationUs))
}

const bounceOut = (p: number) => {
  'worklet'
  if (p < 1 / 2.75) return 7.5625 * p * p
  if (p < 2 / 2.75) return 7.5625 * (p - 1.5 / 2.75) ** 2 + 0.75
  if (p < 2.5 / 2.75) return 7.5625 * (p - 2.25 / 2.75) ** 2 + 0.9375
  return 7.5625 * (p - 2.625 / 2.75) ** 2 + 0.984375
}

const phaseState = (
  kind: TextAnimationKind,
  p: number,
  direction: 1 | -1
): TextAnimationState => {
  'worklet'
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

export const textAnimationAt = (
  text: Animated,
  timeUs: number
): TextAnimationState => {
  'worklet'
  const windows = animationWindowsUs(text)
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
