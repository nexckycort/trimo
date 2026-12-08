import type { Fades } from './fades.ts'
import { transformAtOffset } from './keyframes.ts'
import { normalizeRotation } from './overlays.ts'
import {
  type Clip,
  type ClipAnimation,
  type ClipAnimationKind,
  type Keyframe,
  MAX_CLIP_ANIMATION_US,
  type Project,
  type Transform,
} from './project.ts'
import { clamp, type PlacedClip } from './timeline.ts'

export const MIN_CLIP_ANIMATION_US = 100_000
export const DEFAULT_CLIP_ANIMATION_US = 500_000
export const CLIP_ZOOM_AMOUNT = 0.5
export const CLIP_SPIN_DEGREES = 180

export type ClipAnimationPhase = 'in' | 'out'

const SAMPLES_PER_ANIMATION = 12

type AnimationState = {
  opacity: number
  dx: number
  dy: number
  scale: number
  rotation: number
}

const REST: AnimationState = { opacity: 1, dx: 0, dy: 0, scale: 1, rotation: 0 }

const SLIDE_DIRECTION: Partial<
  Record<ClipAnimationKind, { x: number; y: number }>
> = {
  slideLeft: { x: -1, y: 0 },
  slideRight: { x: 1, y: 0 },
  slideUp: { x: 0, y: -1 },
  slideDown: { x: 0, y: 1 },
}

export const setClipAnimation = (
  project: Project,
  clipId: string,
  phase: ClipAnimationPhase,
  animation: ClipAnimation | null
): Project => {
  const key = phase === 'in' ? 'animIn' : 'animOut'
  const target = project.clips.find((clip) => clip.id === clipId)
  if (!target) return project
  const next = animation && {
    kind: animation.kind,
    durationUs: clamp(
      Math.round(
        Number.isFinite(animation.durationUs)
          ? animation.durationUs
          : DEFAULT_CLIP_ANIMATION_US
      ),
      MIN_CLIP_ANIMATION_US,
      MAX_CLIP_ANIMATION_US
    ),
  }
  const current = target[key] ?? null
  if (current?.kind === next?.kind && current?.durationUs === next?.durationUs)
    return project
  return {
    ...project,
    clips: project.clips.map((clip) =>
      clip === target ? { ...clip, [key]: next } : clip
    ),
  }
}

export const clipAnimationWindows = (clip: Clip, lengthUs: number) => {
  const inUs = clip.animIn?.durationUs ?? 0
  const outUs = clip.animOut?.durationUs ?? 0
  const fit = inUs + outUs > lengthUs ? lengthUs / (inUs + outUs) : 1
  return { inUs: Math.round(inUs * fit), outUs: Math.round(outUs * fit) }
}

export const animatedClipTransform = (
  clip: PlacedClip,
  fades: Fades = { fadeInUs: 0, fadeOutUs: 0 }
): { transform: Transform; keyframes: readonly Keyframe[] } => {
  if (!clip.animIn && !clip.animOut && !fades.fadeInUs && !fades.fadeOutUs)
    return { transform: clip.transform, keyframes: clip.keyframes }
  const lengthUs = clip.endUs - clip.startUs
  const windows = clipAnimationWindows(clip, lengthUs)
  const outStartUs = lengthUs - windows.outUs
  const fadeOutStartUs = lengthUs - fades.fadeOutUs
  const offsets = [
    ...new Set([
      0,
      lengthUs,
      ...samples(0, windows.inUs),
      ...samples(outStartUs, lengthUs),
      ...samples(0, fades.fadeInUs),
      ...samples(fadeOutStartUs, lengthUs),
      ...clip.keyframes
        .map((keyframe) => keyframe.offsetUs)
        .filter((offsetUs) => offsetUs > 0 && offsetUs < lengthUs),
    ]),
  ].sort((a, b) => a - b)
  const keyframes = offsets.map((offsetUs) => {
    const state = clipAnimationState(clip, windows, offsetUs, outStartUs)
    return {
      offsetUs,
      transform: applyState(transformAtOffset(clip, offsetUs), {
        ...state,
        opacity:
          state.opacity *
          progress(offsetUs, fades.fadeInUs) *
          progress(lengthUs - offsetUs, fades.fadeOutUs),
      }),
      easing:
        offsetUs >= Math.max(windows.inUs, fades.fadeInUs) &&
        offsetUs < Math.min(outStartUs, fadeOutStartUs)
          ? userEasing(clip, offsetUs)
          : ('linear' as const),
    }
  })
  return { transform: keyframes[0]!.transform, keyframes }
}

const clipAnimationState = (
  clip: Clip,
  windows: { inUs: number; outUs: number },
  offsetUs: number,
  outStartUs: number
): AnimationState => {
  const entering = clip.animIn
    ? phaseState(clip.animIn.kind, progress(offsetUs, windows.inUs), 'in')
    : REST
  const leaving = clip.animOut
    ? phaseState(
        clip.animOut.kind,
        progress(outStartUs + windows.outUs - offsetUs, windows.outUs),
        'out'
      )
    : REST
  return {
    opacity: entering.opacity * leaving.opacity,
    dx: entering.dx + leaving.dx,
    dy: entering.dy + leaving.dy,
    scale: entering.scale * leaving.scale,
    rotation: entering.rotation + leaving.rotation,
  }
}

const phaseState = (
  kind: ClipAnimationKind,
  rest: number,
  phase: ClipAnimationPhase
): AnimationState => {
  const away = (1 - rest) ** 3
  const eased = 1 - away
  const side = phase === 'in' ? -1 : 1
  if (kind === 'fade') return { ...REST, opacity: rest }
  const slide = SLIDE_DIRECTION[kind]
  if (slide)
    return { ...REST, dx: side * slide.x * away, dy: side * slide.y * away }
  if (kind === 'zoomIn' || kind === 'zoomOut') {
    const growing = kind === 'zoomIn' ? 1 : -1
    return {
      ...REST,
      opacity: eased,
      scale: 1 + side * growing * CLIP_ZOOM_AMOUNT * away,
    }
  }
  return {
    ...REST,
    opacity: eased,
    scale: Math.max(0.05, eased),
    rotation: side * CLIP_SPIN_DEGREES * away,
  }
}

const applyState = (base: Transform, state: AnimationState): Transform => ({
  x: base.x + state.dx,
  y: base.y + state.dy,
  scale: base.scale * state.scale,
  rotation: normalizeRotation(base.rotation + state.rotation),
  opacity: base.opacity * state.opacity,
})

const userEasing = (clip: Clip, offsetUs: number) =>
  clip.keyframes.findLast((keyframe) => keyframe.offsetUs <= offsetUs)
    ?.easing ?? 'linear'

const progress = (elapsedUs: number, durationUs: number) =>
  durationUs <= 0 ? 1 : clamp(elapsedUs / durationUs, 0, 1)

const samples = (fromUs: number, toUs: number) =>
  toUs <= fromUs
    ? []
    : Array.from({ length: SAMPLES_PER_ANIMATION + 1 }, (_, index) =>
        Math.round(fromUs + ((toUs - fromUs) * index) / SAMPLES_PER_ANIMATION)
      )
