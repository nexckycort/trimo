import { clipTransformAt, setClipTransformAt } from './keyframes.ts'
import { flipMask } from './mask.ts'
import type { Clip, Crop, Project } from './project.ts'
import { clamp, layoutClips } from './timeline.ts'

export const MIN_CROP_SPAN = 0.1

type Size = { width: number; height: number }

export type FlipAxis = 'x' | 'y'

export const croppedSize = (source: Size, crop: Crop): Size => ({
  width: source.width * (1 - crop.left - crop.right),
  height: source.height * (1 - crop.top - crop.bottom),
})

export const fitSize = (source: Size, crop: Crop, canvas: Size): Size => {
  const cropped = croppedSize(source, crop)
  if (cropped.width <= 0 || cropped.height <= 0) return canvas
  const scale = Math.min(
    canvas.width / cropped.width,
    canvas.height / cropped.height
  )
  return { width: cropped.width * scale, height: cropped.height * scale }
}

export const fillScale = (
  source: Size,
  crop: Crop,
  canvas: Size,
  rotation: number
) => {
  const fit = fitSize(source, crop, canvas)
  const radians = (rotation * Math.PI) / 180
  const cos = Math.abs(Math.cos(radians))
  const sin = Math.abs(Math.sin(radians))
  return Math.max(
    (canvas.width * cos + canvas.height * sin) / fit.width,
    (canvas.width * sin + canvas.height * cos) / fit.height
  )
}

export const normalizeCrop = (crop: Crop): Crop => {
  const left = clamp(crop.left, 0, 1 - MIN_CROP_SPAN)
  const top = clamp(crop.top, 0, 1 - MIN_CROP_SPAN)
  return {
    left,
    top,
    right: clamp(crop.right, 0, 1 - MIN_CROP_SPAN - left),
    bottom: clamp(crop.bottom, 0, 1 - MIN_CROP_SPAN - top),
  }
}

export const panCrop = (crop: Crop, moveX: number, moveY: number): Crop => {
  const spareX = crop.left + crop.right
  const spareY = crop.top + crop.bottom
  const left = clamp(crop.left - moveX * (1 - spareX), 0, spareX)
  const top = clamp(crop.top - moveY * (1 - spareY), 0, spareY)
  return { left, top, right: spareX - left, bottom: spareY - top }
}

export const setClipCrop = (
  project: Project,
  clipId: string,
  crop: Crop
): Project =>
  updateFraming(project, clipId, (clip) => {
    const next = normalizeCrop(crop)
    return CROP_EDGES.every((edge) => next[edge] === clip.crop[edge])
      ? clip
      : { ...clip, crop: next }
  })

export const flipClip = (
  project: Project,
  clipId: string,
  axis: FlipAxis
): Project =>
  updateFraming(project, clipId, (clip) => ({
    ...clip,
    ...(axis === 'x' ? { flipX: !clip.flipX } : { flipY: !clip.flipY }),
    ...(clip.mask && { mask: flipMask(clip.mask, axis) }),
  }))

export const fitClip = (
  project: Project,
  clipId: string,
  timeUs: number
): Project =>
  setClipTransformAt(project, clipId, timeUs, { x: 0.5, y: 0.5, scale: 1 })

export const fillClip = (
  project: Project,
  clipId: string,
  timeUs: number
): Project => {
  const placed = layoutClips(project.clips).find((clip) => clip.id === clipId)
  const source = placed && clipSourceSize(project, placed)
  if (!placed || !source) return project
  const transform = clipTransformAt(placed, timeUs)
  return setClipTransformAt(project, clipId, timeUs, {
    x: 0.5,
    y: 0.5,
    scale: fillScale(source, placed.crop, project.canvas, transform.rotation),
  })
}

export const rotateClip = (
  project: Project,
  clipId: string,
  timeUs: number
): Project => {
  const placed = layoutClips(project.clips).find((clip) => clip.id === clipId)
  if (!placed) return project
  const rotation = clipTransformAt(placed, timeUs).rotation
  return setClipTransformAt(project, clipId, timeUs, {
    rotation: (Math.floor(rotation / 90 + 1e-6) + 1) * 90,
  })
}

export const clipSourceSize = (project: Project, clip: Clip) => {
  const asset = project.assets[clip.assetId]
  return asset && asset.width > 0 && asset.height > 0
    ? { width: asset.width, height: asset.height }
    : undefined
}

const CROP_EDGES = ['left', 'top', 'right', 'bottom'] as const

const updateFraming = (
  project: Project,
  clipId: string,
  change: (clip: Clip) => Clip
): Project => {
  const target = project.clips.find((clip) => clip.id === clipId)
  if (!target) return project
  const next = change(target)
  if (next === target) return project
  return {
    ...project,
    clips: project.clips.map((clip) => (clip === target ? next : clip)),
  }
}
