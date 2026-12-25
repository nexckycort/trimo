import { fitSize } from './framing.ts'
import { patchTransform } from './overlays.ts'
import { NO_CROP, type Clip, type Project, type Transform } from './project.ts'
import { deleteClip, layoutClips } from './timeline.ts'

export const canMoveClipToOverlay = (project: Project, clip: Clip) =>
  project.clips.length > 1 && clip.speed === 1 && clip.reversed === null

export const moveClipToOverlay = (
  project: Project,
  clipId: string,
  overlayId: string
): Project => {
  const placed = layoutClips(project.clips).find((clip) => clip.id === clipId)
  const asset = placed && project.assets[placed.assetId]
  if (!placed || !asset || !canMoveClipToOverlay(project, placed))
    return project
  const widthRatio =
    fitSize(asset, NO_CROP, project.canvas).width / project.canvas.width
  const toOverlay = (transform: Transform) =>
    patchTransform(transform, { scale: transform.scale * widthRatio })
  const rest = deleteClip(project, clipId)
  return {
    ...rest,
    overlays: [
      ...rest.overlays,
      {
        id: overlayId,
        assetId: placed.assetId,
        startUs: placed.startUs,
        inUs: placed.inUs,
        outUs: placed.outUs,
        transform: toOverlay(placed.transform),
        keyframes: placed.keyframes.map((keyframe) => ({
          ...keyframe,
          transform: toOverlay(keyframe.transform),
        })),
        volume: placed.volume,
        ...(placed.adjust ? { adjust: placed.adjust } : {}),
        ...(placed.mask ? { mask: placed.mask } : {}),
      },
    ],
  }
}
