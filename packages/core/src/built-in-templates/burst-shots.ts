import type { Asset, Clip, Crop, Project } from '../project.ts'

const RUN_FRAMES = 8
export const FRAME_US = 100_000
const RUNS = 18
const FLASHES = 40
const WINDOW_US = 8_000_000
const CARD_LONG_SIDE = 512
const FLASH_LONG_SIDE = 1280
const CROP_STEPS = 10_000

type Shot = {
  id: string
  timeUs: number
  crop: Crop
  maxSize: number
}

export type SlotShots = {
  runs: readonly (readonly Shot[])[]
  flashes: readonly Shot[]
}

export const burstShots = (project: Project): SlotShots[] => {
  const slots = project.clips.slice(1)
  const runs = Math.max(1, Math.floor(RUNS / slots.length))
  const flashes = Math.max(1, Math.floor(FLASHES / slots.length))
  return slots.map((clip) =>
    slotShots(clip, project.assets[clip.assetId], runs, flashes)
  )
}

const slotShots = (
  clip: Clip,
  asset: Asset | undefined,
  runs: number,
  flashes: number
): SlotShots => {
  if (!asset || asset.kind === 'audio') return { runs: [], flashes: [] }
  const { left, top, right, bottom } = clip.crop
  const framing = [left, top, right, bottom]
    .map((side) => Math.round(side * CROP_STEPS))
    .join('_')
  const shot = (timeUs: number, maxSize: number): Shot => ({
    id: `${asset.id}-shot-${timeUs}-${framing}-${maxSize}`,
    timeUs,
    crop: clip.crop,
    maxSize,
  })
  if (asset.kind === 'image')
    return {
      runs: [[shot(0, CARD_LONG_SIDE)]],
      flashes: [shot(0, FLASH_LONG_SIDE)],
    }
  const lastUs = Math.max(0, asset.durationUs - 1)
  const fromUs = Math.min(clip.inUs, lastUs)
  const windowUs = Math.min(WINDOW_US, lastUs - fromUs)
  const at = (offsetUs: number) =>
    Math.round(Math.min(fromUs + offsetUs, lastUs))
  return {
    runs: Array.from({ length: runs }, (_, run) =>
      Array.from({ length: RUN_FRAMES }, (__, frame) =>
        shot(at((run * windowUs) / runs + frame * FRAME_US), CARD_LONG_SIDE)
      )
    ),
    flashes: Array.from({ length: flashes }, (_, flash) =>
      shot(at(((flash + 0.5) * windowUs) / flashes), FLASH_LONG_SIDE)
    ),
  }
}

export const takenShots = (project: Project): SlotShots[] =>
  burstShots(project).map((slot) => ({
    runs: slot.runs
      .map((run) => run.filter(({ id }) => project.assets[id]))
      .filter((run) => run.length > 0),
    flashes: slot.flashes.filter(({ id }) => project.assets[id]),
  }))

export const missingBurstShots = (project: Project) => {
  const slots = burstShots(project)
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
