import {
  type Asset,
  type Canvas,
  type Clip,
  CLIP_FRAMING,
  type Overlay,
  type Project,
} from './project.ts'
import { layoutClips } from './timeline.ts'

const SAME_ASPECT = 0.002
const ROUNDING = 1e-6

export const withoutCoveredClips = (project: Project): Project => {
  const [cover, ...above] = project.overlays
  const asset = cover && project.assets[cover.assetId]
  if (!cover || !asset || !covers(cover, asset, project.canvas)) return project
  const placed = layoutClips(project.clips)
  const last = placed.findIndex((clip) => clip.endUs === cover.outUs)
  const [first, ...rest] = project.clips.slice(0, last + 1)
  if (!first || ![first, ...rest].every(isSilentCut)) return project
  return {
    ...project,
    overlays: above,
    clips: [
      {
        ...CLIP_FRAMING,
        id: first.id,
        assetId: asset.id,
        inUs: 0,
        outUs: cover.outUs,
        volume: 0,
        filter: null,
        fadeInUs: 0,
        fadeOutUs: 0,
        speed: 1,
        reversed: null,
        transform: cover.transform,
        keyframes: cover.keyframes,
      },
      ...project.clips.slice(last + 1),
    ],
  }
}

const isSilentCut = (clip: Clip) => clip.volume === 0 && !clip.transition

const covers = (overlay: Overlay, asset: Asset, canvas: Canvas) =>
  asset.kind === 'image' &&
  /\.jpe?g$/i.test(asset.uri) &&
  overlay.startUs === 0 &&
  overlay.inUs === 0 &&
  !overlay.adjust &&
  !overlay.chroma &&
  !overlay.mask &&
  !overlay.blend &&
  !overlay.cutout &&
  Math.abs(asset.width / asset.height / (canvas.width / canvas.height) - 1) <
    SAME_ASPECT &&
  (overlay.keyframes.length > 0
    ? overlay.keyframes.map((keyframe) => keyframe.transform)
    : [overlay.transform]
  ).every(
    ({ x, y, scale, rotation, opacity }) =>
      opacity === 1 &&
      rotation === 0 &&
      [x, y].every(
        (center) => Math.abs(center - 0.5) <= (scale - 1) / 2 + ROUNDING
      )
  )
