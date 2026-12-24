import type { TextLoop, TextLoopKind } from './project.ts'
import type {
  AnimatedText,
  TextAnimationState,
  TextAnimationWindows,
} from './text-animation.ts'

export const TEXT_LOOP_RAMP_US = 200_000
export const TEXT_CURSOR_BLINK_US = 500_000

export const TEXT_LOOP_PERIOD_US: Readonly<Record<TextLoopKind, number>> = {
  none: 1_000_000,
  pulse: 1_200_000,
  float: 3_000_000,
  blink: 1_000_000,
  shake: 160_000,
  bounce: 800_000,
  wave: 1_600_000,
  glow: 1_500_000,
}

export const applyTextLoop = (
  out: TextAnimationState,
  loop: TextLoop | undefined,
  timeUs: number,
  fromUs: number,
  toUs: number
) => {
  if (!loop || loop.kind === 'none' || timeUs <= fromUs || timeUs >= toUs)
    return
  const rampUs = Math.min(TEXT_LOOP_RAMP_US, (toUs - fromUs) / 2)
  const strength = Math.min(
    1,
    (timeUs - fromUs) / rampUs,
    (toUs - timeUs) / rampUs
  )
  const turn =
    (((timeUs - fromUs) * loop.speed) / TEXT_LOOP_PERIOD_US[loop.kind]) *
    2 *
    Math.PI
  const swell = (1 - Math.cos(turn)) / 2
  switch (loop.kind) {
    case 'pulse':
      out.scale *= 1 + strength * 0.08 * Math.sin(turn)
      return
    case 'float':
      out.dy += strength * 0.012 * Math.sin(turn)
      return
    case 'blink':
      out.opacity *= 1 - strength * 0.85 * swell
      return
    case 'shake':
      out.dx += strength * 0.004 * Math.sin(turn)
      out.dy += strength * 0.003 * Math.sin(turn * 1.37)
      out.rotation += strength * 1.5 * Math.sin(turn * 0.71)
      return
    case 'bounce':
      out.dy -= strength * 0.04 * Math.abs(Math.sin(turn / 2))
      return
    case 'wave':
      out.wave = strength
      out.wavePhase = turn
      return
    case 'glow':
      out.glow = Math.max(out.glow, strength * swell)
  }
}

export const textCursorAt = (
  text: AnimatedText,
  windows: TextAnimationWindows,
  timeUs: number
) => {
  const outFromUs = text.endUs - windows.outUs
  if (windows.outUs > 0 && timeUs >= outFromUs)
    return text.animOut.kind === 'typewriter' && text.animOut.cursor === true
  if (text.animIn.kind !== 'typewriter' || !text.animIn.cursor) return false
  const idleUs = timeUs - text.startUs - windows.inUs
  return (
    idleUs < 0 || idleUs % (TEXT_CURSOR_BLINK_US * 2) >= TEXT_CURSOR_BLINK_US
  )
}
