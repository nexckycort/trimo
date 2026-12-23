import {
  type AnimatedText,
  TEXT_BLUR_RADIUS,
  TEXT_BOUNCE_HEIGHT,
  TEXT_CURSOR_BLINK_US,
  TEXT_LOOP_PERIOD_US,
  TEXT_LOOP_RAMP_US,
  TEXT_SLIDE_DISTANCE,
  TEXT_SPIN_DEGREES,
  TEXT_ZOOM_FROM,
  type TextAnimation,
  type TextAnimationState,
  type TextLoop,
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

const applyPhase = (
  out: TextAnimationState,
  animation: TextAnimation,
  p: number,
  direction: 1 | -1
) => {
  'worklet'
  if (p >= 1) return
  const kind = animation.kind
  const eased = 1 - (1 - p) ** 3
  const away = (1 - eased) * TEXT_SLIDE_DISTANCE * direction
  if (kind === 'fade') out.opacity *= p
  if (kind === 'slideUp' || kind === 'slideDown') {
    out.opacity *= eased
    out.dy += kind === 'slideUp' ? away : -away
  }
  if (kind === 'slideLeft' || kind === 'slideRight') {
    out.opacity *= eased
    out.dx += kind === 'slideLeft' ? away : -away
  }
  if (kind === 'pop') {
    out.opacity *= Math.min(1, p * 3)
    out.scale *= Math.max(
      0.01,
      1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2
    )
  }
  if (kind === 'zoom') {
    out.opacity *= Math.min(1, p * 2)
    out.scale *= TEXT_ZOOM_FROM + (1 - TEXT_ZOOM_FROM) * eased
  }
  if (kind === 'bounce') {
    out.opacity *= Math.min(1, p * 4)
    out.dy -= (1 - bounceOut(p)) * TEXT_BOUNCE_HEIGHT
  }
  if (kind === 'blur') {
    out.opacity *= p
    out.blur = (1 - p) * TEXT_BLUR_RADIUS
  }
  if (kind === 'spin') {
    out.opacity *= Math.min(1, p * 2)
    out.rotation -= direction * (1 - eased) * TEXT_SPIN_DEGREES
    out.scale *= 0.5 + 0.5 * eased
  }
  if (kind === 'glow') {
    out.opacity *= Math.min(1, p * 2)
    out.glow = 1 - p
  }
  if (kind === 'typewriter') {
    out.revealFraction = p
    out.revealBy = animation.unit === 'word' ? 'word' : 'letter'
  }
  if (kind === 'words') {
    out.revealFraction = p
    out.revealBy = 'wordFade'
  }
}

const applyLoop = (
  out: TextAnimationState,
  loop: TextLoop | undefined,
  timeUs: number,
  fromUs: number,
  toUs: number
) => {
  'worklet'
  if (!loop || loop.kind === 'none' || timeUs <= fromUs || timeUs >= toUs)
    return
  const kind = loop.kind
  const rampUs = Math.min(TEXT_LOOP_RAMP_US, (toUs - fromUs) / 2)
  const strength = Math.min(
    1,
    (timeUs - fromUs) / rampUs,
    (toUs - timeUs) / rampUs
  )
  const turn =
    (((timeUs - fromUs) * loop.speed) / TEXT_LOOP_PERIOD_US[kind]) * 2 * Math.PI
  const swell = (1 - Math.cos(turn)) / 2
  if (kind === 'pulse') out.scale *= 1 + strength * 0.08 * Math.sin(turn)
  if (kind === 'float') out.dy += strength * 0.012 * Math.sin(turn)
  if (kind === 'blink') out.opacity *= 1 - strength * 0.85 * swell
  if (kind === 'shake') {
    out.dx += strength * 0.004 * Math.sin(turn)
    out.dy += strength * 0.003 * Math.sin(turn * 1.37)
    out.rotation += strength * 1.5 * Math.sin(turn * 0.71)
  }
  if (kind === 'bounce')
    out.dy -= strength * 0.04 * Math.abs(Math.sin(turn / 2))
  if (kind === 'wave') {
    out.wave = strength
    out.wavePhase = turn
  }
  if (kind === 'glow') out.glow = Math.max(out.glow, strength * swell)
}

const cursorAt = (
  text: AnimatedText,
  windows: { inUs: number; outUs: number },
  timeUs: number
) => {
  'worklet'
  if (windows.outUs > 0 && timeUs >= text.endUs - windows.outUs)
    return text.animOut.kind === 'typewriter' && text.animOut.cursor === true
  if (text.animIn.kind !== 'typewriter' || !text.animIn.cursor) return false
  const idleUs = timeUs - text.startUs - windows.inUs
  return (
    idleUs < 0 || idleUs % (TEXT_CURSOR_BLINK_US * 2) >= TEXT_CURSOR_BLINK_US
  )
}

export const textAnimationAt = (
  text: AnimatedText,
  timeUs: number
): TextAnimationState => {
  'worklet'
  const windows = animationWindowsUs(text)
  const out: TextAnimationState = {
    opacity: 1,
    dx: 0,
    dy: 0,
    scale: 1,
    rotation: 0,
    blur: 0,
    glow: 0,
    wave: 0,
    wavePhase: 0,
    revealFraction: 1,
    revealBy: 'letter',
    cursor: false,
  }
  applyPhase(out, text.animIn, progress(timeUs - text.startUs, windows.inUs), 1)
  applyPhase(
    out,
    text.animOut,
    progress(text.endUs - timeUs, windows.outUs),
    -1
  )
  applyLoop(
    out,
    text.animLoop,
    timeUs,
    text.startUs + windows.inUs,
    text.endUs - windows.outUs
  )
  out.cursor = cursorAt(text, windows, timeUs)
  return out
}

export const isAnimatedText = (text: AnimatedText) => {
  'worklet'
  return (
    text.animIn.kind !== 'none' ||
    text.animOut.kind !== 'none' ||
    (text.animLoop !== undefined && text.animLoop.kind !== 'none')
  )
}
