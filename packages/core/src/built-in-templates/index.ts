import { setClipCrop } from '../framing.ts'
import { type Asset, type Crop, NO_CROP, type Project } from '../project.ts'
import type { Picks } from '../template-picks.ts'
import {
  setSlotStart,
  slotFit,
  slotStartRange,
  type Template,
} from '../template.ts'
import { YEAR_END_ID } from './year-end.ts'

export * from './year-end.ts'
export type { YearEndWords } from './year-end-texts.ts'

export const isBuiltInTemplate = (templateId: string) =>
  templateId === YEAR_END_ID

export const assignPicks = (template: Template, picks: Picks): Picks =>
  isBuiltInTemplate(template.id)
    ? spreadPicks(template.project, picks)
    : template.project.clips.map((_, index) => picks[index])

export const spreadPicks = (project: Project, picks: Picks): Picks => {
  const media = picks.filter((pick) => pick !== undefined)
  return project.clips.reduce<{ next: number; slots: (Asset | undefined)[] }>(
    (spread, clip) => {
      const turn = media.findIndex(
        (_, step) =>
          slotFit(
            project,
            clip.id,
            media[(spread.next + step) % media.length]!
          ) === 'fits'
      )
      const index = (spread.next + turn) % media.length
      return turn === -1
        ? { next: spread.next, slots: [...spread.slots, undefined] }
        : { next: index + 1, slots: [...spread.slots, media[index]] }
    },
    { next: 0, slots: [] }
  ).slots
}

export const coverSlot = (project: Project, clipId: string): Project => {
  const clip = project.clips.find((candidate) => candidate.id === clipId)
  const asset = clip && project.assets[clip.assetId]
  if (!asset) return project
  return setClipCrop(project, clipId, coverCrop(asset, project.canvas))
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
