import type { Mask } from '../look-schema.ts'
import { normalizeMask } from '../mask.ts'
import {
  type Asset,
  type Clip,
  CLIP_FRAMING,
  CLIP_TRANSFORM,
  type Crop,
  type Keyframe,
  type Overlay,
  type Project,
  type Transform,
} from '../project.ts'
import { clamp, clipDurationUs, layoutClips } from '../timeline.ts'

const MASK_RECT_SPAN = 0.8
const MAX_ZOOM = 4
const SMALLEST_INNERMOST = 0.04

type Point = { x: number; y: number }

export type NestedStyle = {
  prefix: string
  stepUs: number
  scales: readonly number[]
  restingScale: number
  spots: readonly Point[]
}

export const clipsDurationUs = (clips: readonly Clip[]) =>
  layoutClips(clips).at(-1)?.endUs ?? 0

export const stillIdOf = (assetId: string) => `${assetId}-still`

export const nestedClips = (
  style: NestedStyle,
  assetId: string,
  lengthsUs: readonly number[]
): Clip[] =>
  lengthsUs.map((lengthUs, index) => ({
    id: `photo-${index + 1}`,
    assetId,
    inUs: 0,
    outUs: lengthUs,
    volume: 0,
    filter: null,
    fadeInUs: 0,
    fadeOutUs: 0,
    speed: 1,
    reversed: null,
    ...CLIP_FRAMING,
    keyframes:
      index === 0
        ? []
        : stepped(style, (scale) =>
            zoomedOut(style, spotOf(style, index), scale)
          ),
  }))

export const isNestedBy = (project: Project, style: NestedStyle) =>
  project.overlays.some((overlay) => overlay.id.startsWith(style.prefix))

export const nestLayers = (project: Project, style: NestedStyle): Project => {
  const placed = layoutClips(project.clips)
  const inner = placed.slice(1).flatMap((clip, index) => {
    const spot = spotOf(style, index + 1)
    const before = placed[index]
    const asset = before && project.assets[before.assetId]
    if (!asset) return []
    return nested(
      style,
      `inner-${index + 1}`,
      { clip: before, asset },
      { startUs: clip.startUs, lengthUs: clipDurationUs(clip) },
      (scale) => ({ center: centerAt(style, spot, scale), scale })
    )
  })
  const innermost = placed.slice(2).flatMap((clip, index) => {
    const spot = spotOf(style, index + 2)
    const innerSpot = spotOf(style, index + 1)
    const before = placed[index]
    const asset = before && stillOf(project, before)
    if (!asset) return []
    return nested(
      style,
      `innermost-${index + 1}`,
      { clip: before, asset },
      {
        startUs: clip.startUs,
        lengthUs: Math.min(clipDurationUs(clip), innermostUs(style)),
      },
      (scale) => {
        const outer = centerAt(style, spot, scale)
        return {
          center: {
            x: outer.x + scale * (innerSpot.x - 0.5),
            y: outer.y + scale * (innerSpot.y - 0.5),
          },
          scale: scale * style.restingScale,
        }
      }
    )
  })
  return {
    ...project,
    overlays: [
      ...inner,
      ...innermost,
      ...project.overlays.filter(
        (overlay) => !overlay.id.startsWith(style.prefix)
      ),
    ],
  }
}

const innermostUs = (style: NestedStyle) => {
  const lost = style.scales.findIndex(
    (scale) => scale * style.restingScale < SMALLEST_INNERMOST
  )
  return lost === -1 ? Infinity : Math.round(lost * style.stepUs)
}

const stillOf = (project: Project, clip: Clip) => {
  const asset = project.assets[clip.assetId]
  return asset?.kind === 'video' ? project.assets[stillIdOf(asset.id)] : asset
}

const nested = (
  style: NestedStyle,
  id: string,
  { clip, asset }: { clip: Clip; asset: Asset },
  span: { startUs: number; lengthUs: number },
  frameAt: (scale: number) => { center: Point; scale: number }
): Overlay[] => {
  const { left, top, right, bottom } = clip.crop
  const width = 1 - left - right
  const height = 1 - top - bottom
  const steps = stepped(style, (step) => {
    const frame = frameAt(step)
    return {
      ...CLIP_TRANSFORM,
      x: frame.center.x + (frame.scale * (0.5 - left - width / 2)) / width,
      y: frame.center.y + (frame.scale * (0.5 - top - height / 2)) / height,
      scale: clamp(frame.scale / width, 0.05, 4),
    }
  })
  const mask = frameMask(clip.crop)
  return playedOn(clip, asset, span.lengthUs).map((part, index) => {
    const keyframes = stepsFrom(steps, part.atUs)
    return {
      id: `${style.prefix}${id}${index === 0 ? '' : `-${index + 1}`}`,
      assetId: asset.id,
      startUs: span.startUs + part.atUs,
      inUs: part.inUs,
      outUs: part.outUs,
      transform: keyframes[0]?.transform ?? CLIP_TRANSFORM,
      keyframes,
      volume: 0,
      ...(mask && { mask }),
    }
  })
}

const playedOn = (clip: Clip, asset: Asset, lengthUs: number) => {
  if (asset.kind === 'image') return [{ atUs: 0, inUs: 0, outUs: lengthUs }]
  const inUs = clamp(clip.outUs, 0, Math.max(0, asset.durationUs - lengthUs))
  const loopUs = Math.min(lengthUs, asset.durationUs)
  return Array.from({ length: Math.ceil(lengthUs / loopUs) }, (_, index) => {
    const atUs = index * loopUs
    return { atUs, inUs, outUs: inUs + Math.min(loopUs, lengthUs - atUs) }
  })
}

const stepsFrom = (steps: readonly Keyframe[], atUs: number): Keyframe[] => {
  const first = steps.findLastIndex((step) => step.offsetUs <= atUs)
  return steps
    .slice(first)
    .map((step) => ({ ...step, offsetUs: Math.max(0, step.offsetUs - atUs) }))
}

const frameMask = (crop: Crop): Mask | null => {
  const across = maskSpan(crop.left, crop.right)
  const down = maskSpan(crop.top, crop.bottom)
  if (!across.cropped && !down.cropped) return null
  return normalizeMask({
    shape: 'rect',
    feather: 0,
    invert: false,
    x: across.center,
    y: down.center,
    width: across.size,
    height: down.size,
  })
}

const maskSpan = (before: number, after: number) => {
  const span = 1 - before - after
  return span > 0.999
    ? { cropped: false, center: 0.5, size: 2 }
    : {
        cropped: true,
        center: before + span / 2,
        size: span / MASK_RECT_SPAN,
      }
}

export const spotOf = (style: NestedStyle, index: number): Point =>
  style.spots[(index - 1) % style.spots.length] ?? { x: 0.5, y: 0.5 }

const stepped = (
  style: NestedStyle,
  at: (scale: number) => Transform
): Keyframe[] =>
  style.scales.map((scale, step) => ({
    offsetUs: Math.round(step * style.stepUs),
    transform: at(scale),
    easing: 'hold',
  }))

const centerAt = (style: NestedStyle, spot: Point, scale: number): Point => {
  const travel = (scale - style.restingScale) / (1 - style.restingScale)
  return {
    x: spot.x + (0.5 - spot.x) * travel,
    y: spot.y + (0.5 - spot.y) * travel,
  }
}

const zoomedOut = (
  style: NestedStyle,
  spot: Point,
  scale: number
): Transform => {
  const center = centerAt(style, spot, scale)
  const zoom = Math.min(scale / style.restingScale, MAX_ZOOM)
  return {
    ...CLIP_TRANSFORM,
    x: center.x + zoom * (0.5 - spot.x),
    y: center.y + zoom * (0.5 - spot.y),
    scale: zoom,
  }
}
