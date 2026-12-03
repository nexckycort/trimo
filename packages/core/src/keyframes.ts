import {
  finiteOr,
  overlayEndUs,
  patchTransform,
  updateOverlay,
} from './overlays.ts'
import type {
  Easing,
  Overlay,
  Project,
  TextKeyframe,
  TextOverlay,
  Transform,
} from './project.ts'
import { MAX_TEXT_SIZE, MIN_TEXT_SIZE, updateText } from './text.ts'
import { clamp } from './timeline.ts'

export const KEYFRAME_SNAP_US = 50_000

export type KeyframeTarget = { kind: 'overlay' | 'text'; id: string }

export type TextPlacement = Pick<TextOverlay, 'x' | 'y' | 'size'>

type Timed = { offsetUs: number; easing: Easing }

type Keyframed<K extends Timed> = { startUs: number; keyframes: readonly K[] }

export const keyframeSpan = <K extends Timed>(
  keyframes: readonly K[],
  offsetUs: number
) => {
  const index = Math.max(
    0,
    keyframes.findLastIndex((keyframe) => keyframe.offsetUs <= offsetUs)
  )
  const from = keyframes[index]!
  const to = keyframes[Math.min(index + 1, keyframes.length - 1)]!
  if (from === to || offsetUs <= from.offsetUs) return { from, to: from, t: 0 }
  const linear = (offsetUs - from.offsetUs) / (to.offsetUs - from.offsetUs)
  return {
    from,
    to,
    t:
      from.easing === 'easeInOut' ? linear * linear * (3 - 2 * linear) : linear,
  }
}

export const evaluateTransform = (
  overlay: Overlay,
  timeUs: number
): Transform => {
  if (overlay.keyframes.length === 0) return overlay.transform
  const span = keyframeSpan(overlay.keyframes, timeUs - overlay.startUs)
  const from = span.from.transform
  const to = span.to.transform
  return {
    x: lerp(from.x, to.x, span.t),
    y: lerp(from.y, to.y, span.t),
    scale: lerp(from.scale, to.scale, span.t),
    rotation: lerp(from.rotation, to.rotation, span.t),
    opacity: lerp(from.opacity, to.opacity, span.t),
  }
}

export const evaluateTextPlacement = (
  text: TextOverlay,
  timeUs: number
): TextPlacement => {
  if (text.keyframes.length === 0)
    return { x: text.x, y: text.y, size: text.size }
  const span = keyframeSpan(text.keyframes, timeUs - text.startUs)
  return {
    x: lerp(span.from.x, span.to.x, span.t),
    y: lerp(span.from.y, span.to.y, span.t),
    size: lerp(span.from.size, span.to.size, span.t),
  }
}

export const keyframeAt = <K extends Timed>(
  item: Keyframed<K>,
  timeUs: number,
  toleranceUs = KEYFRAME_SNAP_US
) => {
  const offsetUs = timeUs - item.startUs
  return item.keyframes.reduce<K | undefined>((nearest, keyframe) => {
    const distance = Math.abs(keyframe.offsetUs - offsetUs)
    if (distance > toleranceUs) return nearest
    return nearest && Math.abs(nearest.offsetUs - offsetUs) <= distance
      ? nearest
      : keyframe
  }, undefined)
}

export const addKeyframe = (
  project: Project,
  target: KeyframeTarget,
  timeUs: number
): Project => {
  if (target.kind === 'overlay')
    return updateOverlay(project, target.id, (overlay) => {
      if (!isInside(overlay.startUs, overlayEndUs(overlay), timeUs))
        return overlay
      if (keyframeAt(overlay, timeUs)) return overlay
      return {
        ...overlay,
        keyframes: upsert(overlay.keyframes, {
          offsetUs: Math.round(timeUs - overlay.startUs),
          transform: evaluateTransform(overlay, timeUs),
          easing: 'linear',
        }),
      }
    })
  return updateText(project, target.id, (text) => {
    if (!isInside(text.startUs, text.endUs, timeUs)) return text
    if (keyframeAt(text, timeUs)) return text
    return {
      ...text,
      keyframes: upsert(text.keyframes, {
        offsetUs: Math.round(timeUs - text.startUs),
        ...evaluateTextPlacement(text, timeUs),
        easing: 'linear',
      }),
    }
  })
}

export const removeKeyframe = (
  project: Project,
  target: KeyframeTarget,
  timeUs: number
): Project => {
  if (target.kind === 'overlay')
    return updateOverlay(project, target.id, (overlay) => {
      const removed = keyframeAt(overlay, timeUs)
      if (!removed) return overlay
      return {
        ...overlay,
        transform:
          overlay.keyframes.length === 1
            ? removed.transform
            : overlay.transform,
        keyframes: overlay.keyframes.filter((keyframe) => keyframe !== removed),
      }
    })
  return updateText(project, target.id, (text) => {
    const removed = keyframeAt(text, timeUs)
    if (!removed) return text
    const placement = text.keyframes.length === 1 ? removed : text
    return {
      ...text,
      x: placement.x,
      y: placement.y,
      size: placement.size,
      keyframes: text.keyframes.filter((keyframe) => keyframe !== removed),
    }
  })
}

export const setKeyframeEasing = (
  project: Project,
  target: KeyframeTarget,
  timeUs: number,
  easing: Easing
): Project => {
  const withEasing = <K extends Timed>(keyframes: readonly K[], found?: K) =>
    found && found.easing !== easing
      ? keyframes.map((keyframe) =>
          keyframe === found ? { ...keyframe, easing } : keyframe
        )
      : keyframes
  if (target.kind === 'overlay')
    return updateOverlay(project, target.id, (overlay) => ({
      ...overlay,
      keyframes: withEasing(overlay.keyframes, keyframeAt(overlay, timeUs)),
    }))
  return updateText(project, target.id, (text) => ({
    ...text,
    keyframes: withEasing(text.keyframes, keyframeAt(text, timeUs)),
  }))
}

export const setTransformAt = (
  project: Project,
  overlayId: string,
  timeUs: number,
  patch: Partial<Transform>
): Project =>
  updateOverlay(project, overlayId, (overlay) => {
    if (overlay.keyframes.length === 0)
      return { ...overlay, transform: patchTransform(overlay.transform, patch) }
    const atUs = clamp(timeUs, overlay.startUs, overlayEndUs(overlay))
    const existing = keyframeAt(overlay, atUs)
    const base = existing?.transform ?? evaluateTransform(overlay, atUs)
    const transform = patchTransform(base, patch)
    if (transform === base) return overlay
    return {
      ...overlay,
      keyframes: upsert(overlay.keyframes, {
        offsetUs: existing?.offsetUs ?? Math.round(atUs - overlay.startUs),
        transform,
        easing: existing?.easing ?? 'linear',
      }),
    }
  })

export const setTextPlacementAt = (
  project: Project,
  textId: string,
  timeUs: number,
  patch: Partial<TextPlacement>
): Project =>
  updateText(project, textId, (text) => {
    if (text.keyframes.length === 0)
      return { ...text, ...patchPlacement(text, patch) }
    const atUs = clamp(timeUs, text.startUs, text.endUs)
    const existing = keyframeAt(text, atUs)
    const base = existing ?? evaluateTextPlacement(text, atUs)
    const keyframe: TextKeyframe = {
      offsetUs: existing?.offsetUs ?? Math.round(atUs - text.startUs),
      ...patchPlacement(base, patch),
      easing: existing?.easing ?? 'linear',
    }
    if (PLACEMENT_FIELDS.every((field) => keyframe[field] === base[field]))
      return text
    return { ...text, keyframes: upsert(text.keyframes, keyframe) }
  })

const PLACEMENT_FIELDS = ['x', 'y', 'size'] as const

const patchPlacement = (
  current: TextPlacement,
  patch: Partial<TextPlacement>
): TextPlacement => ({
  x: clamp(finiteOr(patch.x, current.x), 0, 1),
  y: clamp(finiteOr(patch.y, current.y), 0, 1),
  size: clamp(finiteOr(patch.size, current.size), MIN_TEXT_SIZE, MAX_TEXT_SIZE),
})

const lerp = (from: number, to: number, t: number) => from + (to - from) * t

const isInside = (startUs: number, endUs: number, timeUs: number) =>
  timeUs >= startUs && timeUs <= endUs

const upsert = <K extends Timed>(keyframes: readonly K[], keyframe: K) => {
  const rest = keyframes.filter((other) => other.offsetUs !== keyframe.offsetUs)
  const index = rest.findIndex((other) => other.offsetUs > keyframe.offsetUs)
  if (index === -1) return [...rest, keyframe]
  return [...rest.slice(0, index), keyframe, ...rest.slice(index)]
}
