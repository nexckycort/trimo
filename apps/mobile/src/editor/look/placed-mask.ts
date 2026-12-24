import {
  type LookTarget,
  type Mask,
  maskPlacement,
  type Project,
  setMask,
} from '@trimo/core'
import type { LiveMask } from './mask-geometry'

export const maskOf = (project: Project, target: LookTarget): Mask | null =>
  (target.kind === 'clip' ? project.clips : project.overlays).find(
    (item) => item.id === target.id
  )?.mask ?? null

export const liveMask = (mask: Mask): LiveMask => ({
  ...maskPlacement(mask),
  feather: mask.feather,
})

export const placeMask = (
  project: Project,
  target: LookTarget,
  placed: Partial<LiveMask>
): Project => {
  const mask = maskOf(project, target)
  return mask ? setMask(project, target, { ...mask, ...placed }) : project
}
