import type {
  TextAnimation,
  TextAnimationKind,
  TextOverlay,
} from './project.ts'
import { applyTextLoop, textCursorAt } from './text-loop.ts'

export const TEXT_SLIDE_DISTANCE = 0.1
export const TEXT_BOUNCE_HEIGHT = 0.15
export const TEXT_ZOOM_FROM = 0.3
export const TEXT_SPIN_DEGREES = 180
export const TEXT_BLUR_RADIUS = 0.5

export type TextRevealBy = 'letter' | 'word' | 'wordFade'

export type TextAnimationState = {
  opacity: number
  dx: number
  dy: number
  scale: number
  rotation: number
  blur: number
  glow: number
  wave: number
  wavePhase: number
  revealFraction: number
  revealBy: TextRevealBy
  cursor: boolean
}

export type AnimatedText = Pick<
  TextOverlay,
  'startUs' | 'endUs' | 'animIn' | 'animOut' | 'animLoop'
>

export type TextAnimationWindows = { inUs: number; outUs: number }

export const textAnimationWindows = (
  text: Pick<AnimatedText, 'startUs' | 'endUs' | 'animIn' | 'animOut'>
): TextAnimationWindows => {
  const lengthUs = Math.max(0, text.endUs - text.startUs)
  const inUs = text.animIn.kind === 'none' ? 0 : text.animIn.durationUs
  const outUs = text.animOut.kind === 'none' ? 0 : text.animOut.durationUs
  const fit = inUs + outUs > lengthUs ? lengthUs / (inUs + outUs) : 1
  return { inUs: inUs * fit, outUs: outUs * fit }
}

export const settledTextState = (): TextAnimationState => ({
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
})

const SETTLED: Readonly<TextAnimationState> = settledTextState()

export const textAnimationState = (
  text: AnimatedText,
  timeUs: number
): TextAnimationState =>
  writeTextAnimationState(
    settledTextState(),
    text,
    textAnimationWindows(text),
    timeUs
  )

export const writeTextAnimationState = (
  out: TextAnimationState,
  text: AnimatedText,
  windows: TextAnimationWindows,
  timeUs: number
): TextAnimationState => {
  Object.assign(out, SETTLED)
  applyPhase(out, text.animIn, progress(timeUs - text.startUs, windows.inUs), 1)
  applyPhase(
    out,
    text.animOut,
    progress(text.endUs - timeUs, windows.outUs),
    -1
  )
  applyTextLoop(
    out,
    text.animLoop,
    timeUs,
    text.startUs + windows.inUs,
    text.endUs - windows.outUs
  )
  out.cursor = textCursorAt(text, windows, timeUs)
  return out
}

export const revealedCharacters = (revealFraction: number, count: number) =>
  Math.min(count, Math.max(0, Math.floor(revealFraction * count)))

export const isRevealing = (kind: TextAnimationKind) =>
  kind === 'typewriter' || kind === 'words'

const progress = (elapsedUs: number, durationUs: number) =>
  durationUs <= 0 ? 1 : Math.min(1, Math.max(0, elapsedUs / durationUs))

const applyPhase = (
  out: TextAnimationState,
  animation: TextAnimation,
  p: number,
  direction: 1 | -1
) => {
  if (p >= 1) return
  const eased = 1 - (1 - p) ** 3
  const away = (1 - eased) * TEXT_SLIDE_DISTANCE * direction
  switch (animation.kind) {
    case 'fade':
      out.opacity *= p
      return
    case 'slideUp':
    case 'slideDown':
      out.opacity *= eased
      out.dy += animation.kind === 'slideUp' ? away : -away
      return
    case 'slideLeft':
    case 'slideRight':
      out.opacity *= eased
      out.dx += animation.kind === 'slideLeft' ? away : -away
      return
    case 'pop':
      out.opacity *= Math.min(1, p * 3)
      out.scale *= Math.max(
        0.01,
        1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2
      )
      return
    case 'zoom':
      out.opacity *= Math.min(1, p * 2)
      out.scale *= TEXT_ZOOM_FROM + (1 - TEXT_ZOOM_FROM) * eased
      return
    case 'bounce':
      out.opacity *= Math.min(1, p * 4)
      out.dy -= (1 - bounceOut(p)) * TEXT_BOUNCE_HEIGHT
      return
    case 'blur':
      out.opacity *= p
      out.blur = (1 - p) * TEXT_BLUR_RADIUS
      return
    case 'spin':
      out.opacity *= Math.min(1, p * 2)
      out.rotation -= direction * (1 - eased) * TEXT_SPIN_DEGREES
      out.scale *= 0.5 + 0.5 * eased
      return
    case 'glow':
      out.opacity *= Math.min(1, p * 2)
      out.glow = 1 - p
      return
    case 'typewriter':
      out.revealFraction = p
      out.revealBy = animation.unit === 'word' ? 'word' : 'letter'
      return
    case 'words':
      out.revealFraction = p
      out.revealBy = 'wordFade'
  }
}

const bounceOut = (p: number) => {
  if (p < 1 / 2.75) return 7.5625 * p * p
  if (p < 2 / 2.75) return 7.5625 * (p - 1.5 / 2.75) ** 2 + 0.75
  if (p < 2.5 / 2.75) return 7.5625 * (p - 2.25 / 2.75) ** 2 + 0.9375
  return 7.5625 * (p - 2.625 / 2.75) ** 2 + 0.984375
}
