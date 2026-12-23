import {
  type EngineText,
  settledTextState,
  type TextAnimationState,
  textAnimationWindows,
  writeTextAnimationState,
  writeTextPlacementAt,
} from '@trimo/core'

export type Placement = TextAnimationState & {
  x: number
  y: number
  size: number
}

export type Timing = {
  startUs: number
  endUs: number
  inUs: number
  outUs: number
  maxSize: number
  reveals: boolean
}

export const createPlacement = (): Placement => ({
  ...settledTextState(),
  x: 0,
  y: 0,
  size: 0,
})

export const timingOf = (text: EngineText): Timing => {
  const windows = textAnimationWindows(text)
  return {
    startUs: text.startUs,
    endUs: text.endUs,
    inUs: windows.inUs,
    outUs: windows.outUs,
    maxSize: maxSizeOf(text),
    reveals: [text.animIn.kind, text.animOut.kind].some(
      (kind) => kind === 'typewriter' || kind === 'words'
    ),
  }
}

export const maxSizeOf = (text: EngineText) =>
  text.keyframes.length === 0
    ? text.size
    : text.keyframes.reduce((max, keyframe) => Math.max(max, keyframe.size), 0)

export const isMoving = (text: EngineText, timing: Timing, timeUs: number) =>
  text.keyframes.length > 1 ||
  timeUs - timing.startUs < timing.inUs ||
  timing.endUs - timeUs < timing.outUs ||
  text.animLoop.kind !== 'none' ||
  (text.animIn.kind === 'typewriter' && text.animIn.cursor === true)

export const place = (
  out: Placement,
  text: EngineText,
  timing: Timing,
  timeUs: number
) => {
  writeTextPlacementAt(text, timeUs, out)
  writeTextAnimationState(out, text, timing, timeUs)
  out.x += out.dx
  out.y += out.dy
  out.scale *= out.size / timing.maxSize
  return out
}
