import {
  type Asset,
  type Clip,
  type Crop,
  NO_CROP,
  type Project,
} from '../project.ts'

export const FRAME_US = 100_000
const WINDOW_US = 8_000_000
const CARD_LONG_SIDE = 512
const FLASH_LONG_SIDE = 1280
const CROP_STEPS = 10_000

type Shot = {
  id: string
  timeUs: number
  crop: Crop
  maxSize: number
  width: number
  height: number
}

export type ShotPlan = {
  frames: (slots: number) => number
  runs: number
  flashes: number
  framed: boolean
}

export type SlotShots = {
  runs: readonly (readonly Shot[])[]
  flashes: readonly Shot[]
}

const slotShots = (project: Project, plan: ShotPlan): SlotShots[] => {
  const slots = project.clips.slice(1)
  const share = {
    frames: plan.frames(slots.length),
    runs: Math.max(1, Math.floor(plan.runs / slots.length)),
    flashes: Math.floor(plan.flashes / slots.length),
  }
  return slots.map((clip) =>
    shotsOf(
      clip,
      project.assets[clip.assetId],
      plan.framed ? clip.crop : NO_CROP,
      share
    )
  )
}

const shotsOf = (
  clip: Clip,
  asset: Asset | undefined,
  crop: Crop,
  share: { frames: number; runs: number; flashes: number }
): SlotShots => {
  if (!asset || asset.kind === 'audio') return { runs: [], flashes: [] }
  const framing = [crop.left, crop.top, crop.right, crop.bottom]
    .map((side) => Math.round(side * CROP_STEPS))
    .join('_')
  const shot = (timeUs: number, maxSize: number): Shot => ({
    id: `${asset.id}-shot-${timeUs}-${framing}-${maxSize}`,
    timeUs,
    crop,
    maxSize,
    ...sizeOf(asset, crop, maxSize),
  })
  if (asset.kind === 'image')
    return {
      runs: [[shot(0, CARD_LONG_SIDE)]],
      flashes: share.flashes > 0 ? [shot(0, FLASH_LONG_SIDE)] : [],
    }
  const lastUs = Math.max(0, asset.durationUs - 1)
  const fromUs = Math.min(clip.inUs, lastUs)
  const windowUs = Math.min(WINDOW_US, lastUs - fromUs)
  const at = (offsetUs: number) =>
    Math.round(Math.min(fromUs + offsetUs, lastUs))
  return {
    runs: Array.from({ length: share.runs }, (_, run) =>
      Array.from({ length: share.frames }, (__, frame) =>
        shot(
          at((run * windowUs) / share.runs + frame * FRAME_US),
          CARD_LONG_SIDE
        )
      )
    ),
    flashes: Array.from({ length: share.flashes }, (_, flash) =>
      shot(at(((flash + 0.5) * windowUs) / share.flashes), FLASH_LONG_SIDE)
    ),
  }
}

const sizeOf = (asset: Asset, crop: Crop, maxSize: number) => {
  const width = asset.width * (1 - crop.left - crop.right)
  const height = asset.height * (1 - crop.top - crop.bottom)
  const longest = Math.max(width, height)
  if (longest <= 0) return { width: 0, height: 0 }
  return {
    width: Math.round((maxSize * width) / longest),
    height: Math.round((maxSize * height) / longest),
  }
}

export const takenShots = (project: Project, plan: ShotPlan): SlotShots[] =>
  slotShots(project, plan).map((slot) => ({
    runs: slot.runs
      .map((run) => run.filter(({ id }) => project.assets[id]))
      .filter((run) => run.length > 0),
    flashes: slot.flashes.filter(({ id }) => project.assets[id]),
  }))

export const shotIds = (slots: readonly SlotShots[]) =>
  slots.flatMap(({ runs, flashes }) =>
    [...runs.flat(), ...flashes].map(({ id }) => id)
  )

export const shotsToTake = (project: Project, plan: ShotPlan) => {
  const slots = slotShots(project, plan)
  return project.clips.slice(1).flatMap((clip, index) => {
    const asset = project.assets[clip.assetId]
    const slot = slots[index]
    if (!asset || !slot) return []
    const shots = new Map(
      [...slot.runs.flat(), ...slot.flashes]
        .filter(({ id }) => !project.assets[id])
        .map((shot) => [shot.id, shot])
    )
    return shots.size > 0 ? [{ asset, shots: [...shots.values()] }] : []
  })
}
