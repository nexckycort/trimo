import { overlayEndUs } from './overlays.ts'
import {
  CLIP_FRAMING,
  type Crop,
  type Keyframe,
  type Project,
  type Transform,
} from './project.ts'
import { clipDurationUs, layoutClips } from './timeline.ts'

type Size = { width: number; height: number }

export type OverlayTarget = {
  id: string
  startUs: number
  endUs: number
  transform: Transform
  keyframes: readonly Keyframe[]
  aspect: number
}
export type ClipTarget = Omit<OverlayTarget, 'aspect'> & {
  source: Size
  crop: Crop
}

export const previewMediaTargets = (
  project: Project
): { overlays: OverlayTarget[]; clips: ClipTarget[] } => ({
  overlays: project.overlays.flatMap((overlay) => {
    const asset = project.assets[overlay.assetId]
    if (!asset || asset.width <= 0) return []
    return [
      {
        id: overlay.id,
        startUs: overlay.startUs,
        endUs: overlayEndUs(overlay),
        transform: overlay.transform,
        keyframes: overlay.keyframes,
        aspect: asset.height / asset.width,
      },
    ]
  }),
  clips: layoutClips(project.clips).flatMap((clip) => {
    const asset = project.assets[clip.assetId]
    if (!asset || asset.width <= 0 || asset.height <= 0) return []
    return [
      {
        id: clip.id,
        startUs: clip.startUs,
        endUs: clip.startUs + clipDurationUs(clip),
        transform: clip.transform,
        keyframes: clip.keyframes,
        source: { width: asset.width, height: asset.height },
        crop: clip.crop,
      },
    ]
  }),
})

export type CropGrab =
  | 'move'
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'topLeft'
  | 'topRight'
  | 'bottomLeft'
  | 'bottomRight'

export type CropRatio = 'free' | '1:1' | '9:16' | '16:9'

export const CROP_RATIOS: readonly CropRatio[] = ['free', '1:1', '9:16', '16:9']

export type CropEdge = 'left' | 'right' | 'top' | 'bottom'

export const CROP_EDGES: readonly CropEdge[] = [
  'left',
  'right',
  'top',
  'bottom',
]

export const showUncropped = (
  project: Project,
  clipId: string | null
): Project =>
  clipId === null
    ? project
    : {
        ...project,
        clips: project.clips.map((clip) => {
          if (clip.id !== clipId) return clip
          const { mask: _, ...unmasked } = clip
          return { ...unmasked, ...CLIP_FRAMING }
        }),
      }
