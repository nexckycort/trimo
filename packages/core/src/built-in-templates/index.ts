import { setClipCrop } from '../framing.ts'
import {
  type Asset,
  type Clip,
  type Crop,
  NO_CROP,
  type Project,
} from '../project.ts'
import type { Picks } from '../template-picks.ts'
import {
  setSlotStart,
  slotFit,
  slotStartRange,
  swapSlots,
  type Template,
} from '../template.ts'
import { backdropPicks, cardStills } from './backdrop.ts'
import { burstLayers, isBurst } from './burst-layers.ts'
import { missingBurstShots } from './burst-shots.ts'
import { isNestedBy, nestLayers, spotOf } from './nested-layers.ts'
import {
  MAX_NESTED_PHOTOS,
  NESTED_PHOTOS_ID,
  NESTED_PHOTOS_STYLE,
  nestedPhotosFor,
} from './nested-photos.ts'
import {
  MAX_NESTED_VIDEOS,
  NESTED_VIDEOS_ID,
  NESTED_VIDEOS_STYLE,
  nestedVideosFor,
  nestedVideoStills,
} from './nested-videos.ts'
import { isTunnel, tunnelLayers } from './tunnel-layers.ts'
import { MAX_BURST_PICKS, YEAR_BURST_ID, yearBurstFor } from './year-burst.ts'
import { YEAR_END_CLOSING_SLOTS, YEAR_END_ID } from './year-end.ts'
import {
  MAX_TUNNEL_PICKS,
  TUNNEL_STILL_LONG_SIDE,
  YEAR_TUNNEL_ID,
  yearTunnelFor,
} from './year-tunnel.ts'

export {
  MAX_NESTED_PHOTOS,
  MIN_NESTED_PHOTOS,
  NESTED_PHOTOS_ID,
  type NestedPhotosWords,
  nestedPhotosTemplate,
} from './nested-photos.ts'
export {
  addStills,
  MAX_NESTED_VIDEOS,
  MIN_NESTED_VIDEOS,
  NESTED_VIDEOS_ID,
  nestedVideosTemplate,
} from './nested-videos.ts'
export * from './template-music.ts'
export * from './year-end.ts'
export type { YearEndWords } from './year-end-texts.ts'
export { isTunnel } from './tunnel-layers.ts'
export {
  MAX_BURST_PICKS,
  MIN_BURST_PICKS,
  YEAR_BURST_ID,
  type YearBurstWords,
  yearBurstTemplate,
} from './year-burst.ts'
export {
  MAX_TUNNEL_PICKS,
  MIN_TUNNEL_PICKS,
  type TunnelWhites,
  tunnelWhites,
  YEAR_TUNNEL_ID,
  yearTunnelTemplate,
} from './year-tunnel.ts'

export const isBuiltInTemplate = (templateId: string) =>
  templateId === YEAR_END_ID || isNestedTemplate(templateId)

export const isPhotoTemplate = (templateId: string) =>
  templateId === NESTED_PHOTOS_ID

export const isNestedTemplate = (templateId: string) =>
  isPhotoTemplate(templateId) ||
  templateId === NESTED_VIDEOS_ID ||
  hasBackdropSlot(templateId)

const hasBackdropSlot = (templateId: string) =>
  templateId === YEAR_TUNNEL_ID || templateId === YEAR_BURST_ID

export const hasBackdrop = (project: Project) =>
  isTunnel(project) || isBurst(project)

export const maxPicksOf = (template: Template) => {
  if (isPhotoTemplate(template.id)) return MAX_NESTED_PHOTOS
  if (template.id === YEAR_TUNNEL_ID) return MAX_TUNNEL_PICKS
  if (template.id === YEAR_BURST_ID) return MAX_BURST_PICKS
  return template.id === NESTED_VIDEOS_ID
    ? MAX_NESTED_VIDEOS
    : template.project.clips.length
}

export const missingStills = (project: Project) => [
  ...nestedVideoStills(project),
  ...(isTunnel(project) ? cardStills(project, TUNNEL_STILL_LONG_SIDE) : []),
]

export const missingShots = (project: Project) =>
  isBurst(project) ? missingBurstShots(project) : []

export const nestedInside = (project: Project, clipId: string) => {
  const style = nestedStyleOf(project)
  const index = project.clips.findIndex((clip) => clip.id === clipId)
  const clip = project.clips[index - 1]
  const asset = clip && project.assets[clip.assetId]
  return style && asset
    ? {
        asset,
        clip,
        ...spotOf(style, index),
        scale: style.restingScale,
      }
    : null
}

const nestedStyleOf = (project: Project) =>
  [NESTED_VIDEOS_STYLE, NESTED_PHOTOS_STYLE].find((candidate) =>
    isNestedBy(project, candidate)
  )

export const syncNestedLayers = (project: Project): Project => {
  if (isTunnel(project)) return tunnelLayers(project)
  if (isBurst(project)) return burstLayers(project)
  const style = nestedStyleOf(project)
  return style ? nestLayers(project, style) : project
}

export const templateForPicks = (
  template: Template,
  picks: Picks
): Template => {
  if (isPhotoTemplate(template.id))
    return nestedPhotosFor(template, picks.length)
  if (template.id === YEAR_TUNNEL_ID)
    return yearTunnelFor(template, picks.length)
  if (template.id === YEAR_BURST_ID) return yearBurstFor(template, picks.length)
  return template.id === NESTED_VIDEOS_ID
    ? nestedVideosFor(template, picks)
    : template
}

export const assignPicks = (template: Template, picks: Picks): Picks => {
  if (isNestedTemplate(template.id)) {
    const media = picks.filter((pick) => pick !== undefined)
    const slots = templateForPicks(template, media).project.clips
    if (hasBackdropSlot(template.id)) return backdropPicks(media, slots.length)
    return slots.map((_, index) => media.at(index % media.length))
  }
  return isBuiltInTemplate(template.id)
    ? spreadPicks(template.project, picks)
    : template.project.clips.map((_, index) => picks[index])
}

export const spreadPicks = (project: Project, picks: Picks): Picks => {
  const media = picks.filter((pick) => pick !== undefined)
  const closing = project.clips.slice(-YEAR_END_CLOSING_SLOTS)
  const opening = project.clips.slice(0, -YEAR_END_CLOSING_SLOTS)
  const videos = media
    .filter(
      (asset) =>
        asset.kind === 'video' &&
        closing.every((clip) => slotFit(project, clip.id, asset) === 'fits')
    )
    .slice(-YEAR_END_CLOSING_SLOTS)
  const others = media.filter((asset) => !videos.includes(asset))
  const enough = media.length > opening.length
  const last = enough ? [...others.slice(opening.length), ...videos] : videos
  const filled = new Map([
    ...inTurns(project, opening, enough ? others : media, media),
    ...inTurns(project, closing, last, media),
  ])
  return project.clips.map((clip) => filled.get(clip.id))
}

const inTurns = (
  project: Project,
  clips: readonly Clip[],
  preferred: readonly Asset[],
  media: readonly Asset[]
) =>
  clips.reduce<{ next: number; slots: [string, Asset | undefined][] }>(
    (turns, clip) => {
      const fits = (asset: Asset) => slotFit(project, clip.id, asset) === 'fits'
      const pick =
        [
          ...preferred.slice(turns.next),
          ...preferred.slice(0, turns.next),
        ].find(fits) ?? media.find(fits)
      return {
        next:
          pick && preferred.includes(pick)
            ? (preferred.indexOf(pick) + 1) % preferred.length
            : turns.next,
        slots: [...turns.slots, [clip.id, pick]],
      }
    },
    { next: 0, slots: [] }
  ).slots

export const coverSlot = (project: Project, clipId: string): Project => {
  const clip = project.clips.find((candidate) => candidate.id === clipId)
  const asset = clip && project.assets[clip.assetId]
  if (!asset) return project
  return setClipCrop(project, clipId, coverCrop(asset, project.canvas))
}

export const swapCoveredSlots = (
  project: Project,
  clipId: string,
  otherId: string
): Project => {
  const crop = project.clips.find((clip) => clip.id === clipId)?.crop
  const otherCrop = project.clips.find((clip) => clip.id === otherId)?.crop
  const swapped = swapSlots(project, clipId, otherId)
  if (swapped === project || !crop || !otherCrop) return project
  return setClipCrop(setClipCrop(swapped, clipId, otherCrop), otherId, crop)
}

export const arrangePicks = (project: Project): Project =>
  project.clips.reduce((current, clip) => {
    const covered = coverSlot(current, clip.id)
    const range = slotStartRange(covered, clip.id)
    if (!range) return covered
    const uses = project.clips.filter((use) => use.assetId === clip.assetId)
    return setSlotStart(
      covered,
      clip.id,
      (range.maxInUs * (uses.indexOf(clip) + 1)) / (uses.length + 1)
    )
  }, project)

type Size = { width: number; height: number }

const coverCrop = (source: Size, canvas: Size): Crop => {
  if (source.width === 0 || source.height === 0) return NO_CROP
  const ratio = canvas.width / canvas.height / (source.width / source.height)
  const side = (1 - Math.min(ratio, 1 / ratio)) / 2
  return ratio < 1
    ? { ...NO_CROP, left: side, right: side }
    : { ...NO_CROP, top: side, bottom: side }
}
