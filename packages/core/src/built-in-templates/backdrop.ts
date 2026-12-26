import {
  type Asset,
  type Clip,
  CLIP_FRAMING,
  CLIP_TRANSFORM,
  type Keyframe,
  type Overlay,
  type Project,
} from '../project.ts'
import { clamp, layoutClips } from '../timeline.ts'

type Backdrop = {
  id: string
  lengthUs: number
  keyframes: (fromUs: number, toUs: number) => readonly Keyframe[]
}

export type Scene = {
  project: Project
  runs: ReadonlyMap<string, readonly string[]>
}

export type Picture = Pick<Asset, 'uri' | 'width' | 'height'>

export const picture = (id: string, source: Picture): Asset => ({
  id,
  uri: source.uri,
  width: source.width,
  height: source.height,
  kind: 'image',
  durationUs: 0,
})

export const backdropMark = (
  backdrop: Pick<Backdrop, 'id' | 'lengthUs'>,
  assetId: string
): Overlay => whole(backdrop.id, assetId, 0, backdrop.lengthUs)

export const whole = (
  id: string,
  assetId: string,
  startUs: number,
  endUs: number
): Overlay => ({
  id,
  assetId,
  startUs,
  inUs: 0,
  outUs: endUs - startUs,
  transform: CLIP_TRANSFORM,
  keyframes: [],
  volume: 0,
})

export const keepingAssets = (
  project: Project,
  backdrop: Pick<Backdrop, 'id' | 'lengthUs'> & { prefix: string },
  assetIds: readonly string[]
): Project => {
  const first = project.clips[0]
  if (!first || !isMarked(project, backdrop.id)) return project
  const kept = new Set(assetIds.filter((id) => project.assets[id]))
  return {
    ...project,
    overlays: [
      backdropMark(backdrop, first.assetId),
      ...[...kept].map((assetId, index) =>
        whole(
          `${backdrop.prefix}kept-${index + 1}`,
          assetId,
          0,
          backdrop.lengthUs
        )
      ),
      ...project.overlays.filter(({ id }) => !id.startsWith(backdrop.prefix)),
    ],
  }
}

export const isMarked = (project: Project, id: string) =>
  project.overlays.some((overlay) => overlay.id === id)

export const withBackdrop = (project: Project, backdrop: Backdrop): Project => {
  const first = project.clips[0]
  const asset = first && project.assets[first.assetId]
  if (!asset || !isMarked(project, backdrop.id)) return project
  return {
    ...project,
    overlays: project.overlays.filter(({ id }) => id !== backdrop.id),
    clips: [
      ...playsOf(asset, first.inUs, 0, backdrop.lengthUs).map(
        (play, index): Clip => ({
          ...first,
          ...CLIP_FRAMING,
          id: index === 0 ? first.id : `${first.id}-${index + 1}`,
          inUs: play.inUs,
          outUs: play.inUs + play.toUs - play.fromUs,
          crop: first.crop,
          flipX: first.flipX,
          flipY: first.flipY,
          keyframes: backdrop.keyframes(play.fromUs, play.toUs),
        })
      ),
      ...layoutClips(project.clips).flatMap((placed, index) =>
        placed.startUs >= backdrop.lengthUs
          ? project.clips.slice(index, index + 1)
          : []
      ),
    ],
  }
}

export const playsOf = (
  asset: Asset,
  start: number,
  fromUs: number,
  toUs: number
) => {
  const lengthUs = toUs - fromUs
  if (asset.kind === 'image') return [{ inUs: 0, fromUs, toUs }]
  const inUs = clamp(start, 0, Math.max(0, asset.durationUs - lengthUs))
  const loopUs = Math.min(lengthUs, asset.durationUs)
  return Array.from({ length: Math.ceil(lengthUs / loopUs) }, (_, index) => ({
    inUs,
    fromUs: fromUs + index * loopUs,
    toUs: Math.min(fromUs + (index + 1) * loopUs, toUs),
  }))
}

export const evenSlots = (
  assetId: string,
  count: number,
  lengthUs: number
): Clip[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `photo-${index + 1}`,
    assetId,
    inUs: 0,
    outUs:
      Math.round(((index + 1) * lengthUs) / count) -
      Math.round((index * lengthUs) / count),
    volume: 0,
    filter: null,
    fadeInUs: 0,
    fadeOutUs: 0,
    speed: 1,
    reversed: null,
    ...CLIP_FRAMING,
  }))

export const backdropPicks = (media: readonly Asset[], count: number) => {
  const cards = media.length > 1 ? media.slice(1) : media
  return Array.from({ length: count }, (_, index) =>
    index === 0 ? media[0] : cards[(index - 1) % cards.length]
  )
}
