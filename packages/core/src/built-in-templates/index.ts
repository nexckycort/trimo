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
import { NESTED_PHOTOS_ID, nestedPhotosFor } from './nested-photos.ts'
import { YEAR_END_CLOSING_SLOTS, YEAR_END_ID } from './year-end.ts'

export * from './nested-photos.ts'
export * from './year-end.ts'
export type { YearEndWords } from './year-end-texts.ts'

export const isBuiltInTemplate = (templateId: string) =>
  templateId === YEAR_END_ID || isPhotoTemplate(templateId)

export const isPhotoTemplate = (templateId: string) =>
  templateId === NESTED_PHOTOS_ID

export const templateForPicks = (template: Template, picks: Picks): Template =>
  isPhotoTemplate(template.id)
    ? nestedPhotosFor(template, picks.length)
    : template

export const assignPicks = (template: Template, picks: Picks): Picks => {
  if (isPhotoTemplate(template.id)) {
    const photos = picks.filter((pick) => pick !== undefined)
    return templateForPicks(template, photos).project.clips.map((_, index) =>
      photos.at(index % photos.length)
    )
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
