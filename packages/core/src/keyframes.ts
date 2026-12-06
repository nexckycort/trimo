import {
  finiteOr,
  overlayEndUs,
  patchTransform,
  updateOverlay,
} from './overlays.ts'
import type {
  Easing,
  Keyframe,
  Overlay,
  Project,
  TextKeyframe,
  TextOverlay,
  Transform,
} from './project.ts'
import { MAX_TEXT_SIZE, MIN_TEXT_SIZE, updateText } from './text.ts'
import { clamp, layoutClips, type PlacedClip } from './timeline.ts'

export const KEYFRAME_SNAP_US = 50_000

export type KeyframeTarget = { kind: 'overlay' | 'text' | 'clip'; id: string }

type Animated = { transform: Transform; keyframes: readonly Keyframe[] }

type AnimatedSpan = Animated & { startUs: number; endUs: number }

export type TextPlacement = Pick<TextOverlay, 'x' | 'y' | 'size'>

type Timed = { offsetUs: number; easing: Easing }

type Keyframed<K extends Timed> = { startUs: number; keyframes: readonly K[] }

export const keyframeSpan = <K extends Timed>(
  keyframes: readonly K[],
  offsetUs: number
) => {
  const index = spanIndex(keyframes, offsetUs)
  const from = keyframes[index]!
  const to = keyframes[Math.min(index + 1, keyframes.length - 1)]!
  if (from === to || offsetUs <= from.offsetUs) return { from, to: from, t: 0 }
  return { from, to, t: spanProgress(from, to, offsetUs) }
}

export const easeProgress = (easing: Easing, t: number) => {
  if (easing === 'hold') return 0
  if (easing === 'easeIn') return t * t * t
  if (easing === 'easeOut') return 1 - (1 - t) * (1 - t) * (1 - t)
  if (easing === 'easeInOut') return t * t * (3 - 2 * t)
  return t
}

export const evaluateTransform = (
  overlay: Overlay,
  timeUs: number
): Transform => transformAtOffset(overlay, timeUs - overlay.startUs)

export const transformAtOffset = (
  item: Animated,
  offsetUs: number
): Transform =>
  item.keyframes.length === 0
    ? item.transform
    : writeTransformAt(item, offsetUs, { ...item.transform })

export type TransformValues = { -readonly [K in keyof Transform]: number }

export const writeTransformAt = (
  item: Animated,
  offsetUs: number,
  out: TransformValues
) => {
  const keyframes = item.keyframes
  const index = spanIndex(keyframes, offsetUs)
  const first = keyframes[index]
  const next = keyframes[Math.min(index + 1, keyframes.length - 1)]
  const from = (first ?? item).transform
  const to = next?.transform ?? from
  const t = first && next ? spanProgress(first, next, offsetUs) : 0
  out.x = lerp(from.x, to.x, t)
  out.y = lerp(from.y, to.y, t)
  out.scale = lerp(from.scale, to.scale, t)
  out.rotation = lerpDegrees(from.rotation, to.rotation, t)
  out.opacity = lerp(from.opacity, to.opacity, t)
  return out
}

const spanIndex = (keyframes: readonly Timed[], offsetUs: number) => {
  for (let index = keyframes.length - 1; index > 0; index--)
    if (keyframes[index]!.offsetUs <= offsetUs) return index
  return 0
}

const spanProgress = (from: Timed, to: Timed, offsetUs: number) =>
  from === to || offsetUs <= from.offsetUs
    ? 0
    : easeProgress(
        from.easing,
        (offsetUs - from.offsetUs) / (to.offsetUs - from.offsetUs)
      )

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
  if (target.kind !== 'text')
    return updateAnimated(project, target, (item) => {
      if (!isInside(item.startUs, item.endUs, timeUs)) return item
      if (keyframeAt(item, timeUs)) return item
      return {
        ...item,
        keyframes: upsert(item.keyframes, {
          offsetUs: Math.round(timeUs - item.startUs),
          transform: transformAtOffset(item, timeUs - item.startUs),
          easing: 'linear',
        }),
      }
    })
  return updateText(project, target.id, (text) => {
    if (!isInside(text.startUs, text.endUs, timeUs)) return text
    if (keyframeAt(text, timeUs)) return text
    return {
      ...text,
      ...(text.group === 'captions' && { unlinked: true }),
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
  if (target.kind !== 'text')
    return updateAnimated(project, target, (item) => {
      const removed = keyframeAt(item, timeUs)
      if (!removed) return item
      return {
        ...item,
        transform:
          item.keyframes.length === 1 ? removed.transform : item.transform,
        keyframes: item.keyframes.filter((keyframe) => keyframe !== removed),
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
  if (target.kind !== 'text')
    return updateAnimated(project, target, (item) => ({
      ...item,
      keyframes: withEasing(item.keyframes, keyframeAt(item, timeUs)),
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
  updateAnimated(project, { kind: 'overlay', id: overlayId }, (item) =>
    withTransformAt(item, timeUs, patch)
  )

export const setClipTransformAt = (
  project: Project,
  clipId: string,
  timeUs: number,
  patch: Partial<Transform>
): Project =>
  updateAnimated(project, { kind: 'clip', id: clipId }, (item) =>
    withTransformAt(item, timeUs, patch)
  )

const withTransformAt = <T extends AnimatedSpan>(
  item: T,
  timeUs: number,
  patch: Partial<Transform>
): T => {
  if (item.keyframes.length === 0)
    return { ...item, transform: patchTransform(item.transform, patch) }
  const atUs = clamp(timeUs, item.startUs, item.endUs)
  const existing = keyframeAt(item, atUs)
  const base =
    existing?.transform ?? transformAtOffset(item, atUs - item.startUs)
  const transform = patchTransform(base, patch)
  if (transform === base) return item
  return {
    ...item,
    keyframes: upsert(item.keyframes, {
      offsetUs: existing?.offsetUs ?? Math.round(atUs - item.startUs),
      transform,
      easing: existing?.easing ?? 'linear',
    }),
  }
}

const updateAnimated = (
  project: Project,
  target: KeyframeTarget,
  change: (item: AnimatedSpan) => AnimatedSpan
): Project => {
  if (target.kind === 'overlay')
    return updateOverlay(project, target.id, (overlay) => ({
      ...overlay,
      ...animation(change({ ...overlay, endUs: overlayEndUs(overlay) })),
    }))
  const placed = layoutClips(project.clips).find(
    (clip) => clip.id === target.id
  )
  if (!placed) return project
  const next = change(placed)
  if (
    next.transform === placed.transform &&
    next.keyframes === placed.keyframes
  )
    return project
  return {
    ...project,
    clips: project.clips.map((clip) =>
      clip.id === target.id ? { ...clip, ...animation(next) } : clip
    ),
  }
}

const animation = (item: Animated): Animated => ({
  transform: item.transform,
  keyframes: item.keyframes,
})

export const clipTransformAt = (clip: PlacedClip, timeUs: number) =>
  transformAtOffset(clip, timeUs - clip.startUs)

export const setTextPlacementAt = (
  project: Project,
  textId: string,
  timeUs: number,
  patch: Partial<TextPlacement>
): Project =>
  updateText(project, textId, (text) =>
    textWithPlacementAt(text, timeUs, patch)
  )

export const textWithPlacementAt = (
  text: TextOverlay,
  timeUs: number,
  patch: Partial<TextPlacement>
): TextOverlay => {
  if (text.keyframes.length === 0) {
    const next = patchPlacement(text, patch)
    return PLACEMENT_FIELDS.every((field) => next[field] === text[field])
      ? text
      : { ...text, ...next }
  }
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
}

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

const lerpDegrees = (from: number, to: number, t: number) =>
  wrapDegrees(from + wrapDegrees(to - from) * t)

const wrapDegrees = (degrees: number) => {
  if (degrees > 180) return degrees - 360
  if (degrees < -180) return degrees + 360
  return degrees
}

const isInside = (startUs: number, endUs: number, timeUs: number) =>
  timeUs >= startUs && timeUs <= endUs

const upsert = <K extends Timed>(keyframes: readonly K[], keyframe: K) => {
  const rest = keyframes.filter((other) => other.offsetUs !== keyframe.offsetUs)
  const index = rest.findIndex((other) => other.offsetUs > keyframe.offsetUs)
  if (index === -1) return [...rest, keyframe]
  return [...rest.slice(0, index), keyframe, ...rest.slice(index)]
}
