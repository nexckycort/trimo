import { transformAtOffset } from './keyframes.ts'
import {
  type Asset,
  type Clip,
  MAX_SPEED,
  MIN_SPEED,
  type Project,
  type ReversedMedia,
} from './project.ts'
import {
  clamp,
  clipAtTime,
  clipDurationUs,
  IMAGE_CLIP_US,
  MIN_CLIP_US,
  splitClip,
  withoutTransition,
} from './timeline.ts'

export const SPEED_PRESETS = [0.5, 1, 1.5, 2, 3] as const
export const MAX_REVERSE_US = 30_000_000

export const setClipSpeed = (
  project: Project,
  clipId: string,
  speed: number
): Project => {
  const target = project.clips.find((clip) => clip.id === clipId)
  if (!target || project.assets[target.assetId]?.kind !== 'video')
    return project
  const applied = fitSpeed(target, speed)
  if (applied === target.speed) return project
  return updateClip(project, clipId, {
    speed: applied,
    keyframes: rescaleKeyframes(target.keyframes, target.speed / applied),
  })
}

export const fitSpeed = (
  source: { inUs: number; outUs: number },
  speed: number
) => {
  const fastestSpeed =
    Math.floor(((source.outUs - source.inUs) * 100) / MIN_CLIP_US) / 100
  return (
    Math.round(
      clamp(
        speed,
        MIN_SPEED,
        Math.max(MIN_SPEED, Math.min(MAX_SPEED, fastestSpeed))
      ) * 100
    ) / 100
  )
}

export const canReverse = (project: Project, clip: Clip) =>
  project.assets[clip.assetId]?.kind === 'video' &&
  (clip.reversed !== null || clip.outUs - clip.inUs <= MAX_REVERSE_US)

export const reverseClip = (
  project: Project,
  clipId: string,
  asset: Asset,
  range: Omit<ReversedMedia, 'assetId'>
): Project => {
  const target = project.clips.find((clip) => clip.id === clipId)
  if (!target || target.reversed !== null) return project
  if (range.inUs > target.inUs || range.outUs < target.outUs) return project
  return {
    ...updateClip(project, clipId, {
      reversed: { assetId: asset.id, inUs: range.inUs, outUs: range.outUs },
    }),
    assets: { ...project.assets, [asset.id]: asset },
  }
}

export const unreverseClip = (project: Project, clipId: string): Project => {
  const target = project.clips.find((clip) => clip.id === clipId)
  if (!target?.reversed) return project
  return updateClip(project, clipId, { reversed: null })
}

export const duplicateClip = (
  project: Project,
  clipId: string,
  newClipId: string
): Project => {
  const index = project.clips.findIndex((clip) => clip.id === clipId)
  const clip = project.clips[index]
  if (!clip) return project
  return {
    ...project,
    clips: [
      ...project.clips.slice(0, index + 1),
      { ...clip, id: newClipId },
      ...project.clips.slice(index + 1),
    ],
  }
}

export const replaceClipMedia = (
  project: Project,
  clipId: string,
  asset: Asset
): Project => {
  const target = project.clips.find((clip) => clip.id === clipId)
  if (!target || asset.kind === 'audio') return project
  const speed = asset.kind === 'image' ? 1 : target.speed
  const wantedUs = Math.round(clipDurationUs(target) * speed)
  const outUs =
    asset.kind === 'image' ? wantedUs : Math.min(asset.durationUs, wantedUs)
  if (outUs / speed < MIN_CLIP_US) return project
  return {
    ...updateClip(project, clipId, {
      assetId: asset.id,
      inUs: 0,
      outUs,
      speed,
      reversed: null,
      stabilize: null,
    }),
    assets: { ...project.assets, [asset.id]: asset },
  }
}

export const insertFreezeFrame = (
  project: Project,
  atUs: number,
  asset: Asset,
  ids: { clipId: string; splitId: string }
): Project => {
  const target = clipAtTime(project, atUs)
  if (!target || asset.kind !== 'image') return project
  const index = project.clips.findIndex((clip) => clip.id === target.id)
  const split = splitClip(project, atUs, ids.splitId)
  const firstHalf = atUs - target.startUs < (target.endUs - target.startUs) / 2
  const at = split === project && firstHalf ? index : index + 1
  return {
    ...split,
    assets: { ...split.assets, [asset.id]: asset },
    clips: [
      ...split.clips.slice(0, at),
      {
        ...project.clips[index]!,
        id: ids.clipId,
        assetId: asset.id,
        inUs: 0,
        outUs: IMAGE_CLIP_US,
        fadeInUs: 0,
        fadeOutUs: 0,
        speed: 1,
        reversed: null,
        transform: transformAtOffset(target, atUs - target.startUs),
        keyframes: [],
        ...withoutTransition(target),
      },
      ...split.clips.slice(at),
    ],
  }
}

const rescaleKeyframes = (keyframes: Clip['keyframes'], factor: number) =>
  keyframes
    .map((keyframe) => ({
      ...keyframe,
      offsetUs: Math.round(keyframe.offsetUs * factor),
    }))
    .filter(
      (keyframe, index, all) =>
        index === 0 || keyframe.offsetUs > all[index - 1]!.offsetUs
    )

const updateClip = (
  project: Project,
  clipId: string,
  change: Partial<Clip>
): Project => ({
  ...project,
  clips: project.clips.map((clip) =>
    clip.id === clipId ? { ...clip, ...change } : clip
  ),
})
