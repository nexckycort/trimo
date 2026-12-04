import {
  type Easing,
  KEYFRAME_SNAP_US,
  type Keyframe,
  type TextOverlay,
  type TextPlacement,
  type Transform,
} from '@trimo/core'

type Timed = { offsetUs: number; easing: Easing }

type Keyframed = { startUs: number; keyframes: readonly Timed[] }

const easeProgress = (easing: Easing, t: number) => {
  'worklet'
  if (easing === 'hold') return 0
  if (easing === 'easeIn') return t * t * t
  if (easing === 'easeOut') return 1 - (1 - t) * (1 - t) * (1 - t)
  if (easing === 'easeInOut') return t * t * (3 - 2 * t)
  return t
}

export const keyframeSpan = <K extends Timed>(
  keyframes: readonly K[],
  offsetUs: number
) => {
  'worklet'
  const index = Math.max(
    0,
    keyframes.findLastIndex((keyframe) => keyframe.offsetUs <= offsetUs)
  )
  const from = keyframes[index]!
  const to = keyframes[Math.min(index + 1, keyframes.length - 1)]!
  if (from === to || offsetUs <= from.offsetUs) return { from, to: from, t: 0 }
  const linear = (offsetUs - from.offsetUs) / (to.offsetUs - from.offsetUs)
  return { from, to, t: easeProgress(from.easing, linear) }
}

const lerp = (from: number, to: number, t: number) => {
  'worklet'
  return from + (to - from) * t
}

const wrapDegrees = (degrees: number) => {
  'worklet'
  if (degrees > 180) return degrees - 360
  if (degrees < -180) return degrees + 360
  return degrees
}

const lerpDegrees = (from: number, to: number, t: number) => {
  'worklet'
  return wrapDegrees(from + wrapDegrees(to - from) * t)
}

type Animated = {
  startUs: number
  transform: Transform
  keyframes: readonly Keyframe[]
}

export const transformAt = (item: Animated, timeUs: number): Transform => {
  'worklet'
  if (item.keyframes.length === 0) return item.transform
  const span = keyframeSpan(item.keyframes, timeUs - item.startUs)
  const from = span.from.transform
  const to = span.to.transform
  return {
    x: lerp(from.x, to.x, span.t),
    y: lerp(from.y, to.y, span.t),
    scale: lerp(from.scale, to.scale, span.t),
    rotation: lerpDegrees(from.rotation, to.rotation, span.t),
    opacity: lerp(from.opacity, to.opacity, span.t),
  }
}

export const textPlacementAt = (
  text: TextOverlay,
  timeUs: number
): TextPlacement => {
  'worklet'
  if (text.keyframes.length === 0)
    return { x: text.x, y: text.y, size: text.size }
  const span = keyframeSpan(text.keyframes, timeUs - text.startUs)
  return {
    x: lerp(span.from.x, span.to.x, span.t),
    y: lerp(span.from.y, span.to.y, span.t),
    size: lerp(span.from.size, span.to.size, span.t),
  }
}

export const nearestKeyframeUs = (
  item: Keyframed,
  timeUs: number,
  toleranceUs: number
) => {
  'worklet'
  const offsetUs = timeUs - item.startUs
  const nearest = item.keyframes.reduce<Timed | null>(
    (best, keyframe) =>
      Math.abs(keyframe.offsetUs - offsetUs) <= toleranceUs &&
      (!best ||
        Math.abs(keyframe.offsetUs - offsetUs) <
          Math.abs(best.offsetUs - offsetUs))
        ? keyframe
        : best,
    null
  )
  return nearest ? item.startUs + nearest.offsetUs : null
}

export const clipKeyframeNear = (
  clip: Keyframed & { endUs: number },
  timeUs: number,
  toleranceUs: number
) => {
  'worklet'
  const keyUs = nearestKeyframeUs(clip, timeUs, toleranceUs)
  return keyUs !== null && keyUs >= clip.startUs && keyUs <= clip.endUs
    ? keyUs
    : null
}

export type KeyframeStatus = 'unavailable' | 'add' | 'remove'

export const keyframeStatus = (
  item: (Keyframed & { endUs: number }) | null,
  timeUs: number
): KeyframeStatus => {
  'worklet'
  if (!item || timeUs < item.startUs || timeUs > item.endUs)
    return 'unavailable'
  return nearestKeyframeUs(item, timeUs, KEYFRAME_SNAP_US) === null
    ? 'add'
    : 'remove'
}
