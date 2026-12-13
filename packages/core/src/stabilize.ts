import { MOTION_TRACK_VERSION } from './motion-track.ts'
import type { Asset, Clip, Project } from './project.ts'
import { STABILIZATION_VERSION } from './stabilization.ts'
import { clamp } from './timeline.ts'

export const STABILIZE_LEVELS = { low: 0.3, medium: 0.6, high: 1 } as const

export type StabilizeLevel = keyof typeof STABILIZE_LEVELS

export const STABILIZE_LEVEL_NAMES: readonly StabilizeLevel[] = [
  'low',
  'medium',
  'high',
]

export type StabilizationStatus =
  | 'off'
  | 'needsAnalysis'
  | 'analyzing'
  | 'ready'
  | 'unavailable'

export type StabilizationTarget = {
  asset: Asset
  strength: number
  key: string
}

export type StabilizationState = {
  uris: Readonly<Record<string, string>>
  unavailable: readonly string[]
  unanalyzed: readonly string[]
  analyzed: readonly string[]
}

export const stabilizationStatus = (
  state: StabilizationState,
  target: StabilizationTarget | undefined
): StabilizationStatus => {
  if (!target) return 'off'
  if (target.key in state.uris) return 'ready'
  if (state.unavailable.includes(target.asset.id)) return 'unavailable'
  if (state.analyzed.includes(target.asset.id)) return 'ready'
  return state.unanalyzed.includes(target.asset.id)
    ? 'needsAnalysis'
    : 'analyzing'
}

export const stabilizeLevelOf = (clip: Clip): StabilizeLevel | null => {
  const strength = clip.stabilize?.strength
  if (!strength) return null
  return STABILIZE_LEVEL_NAMES.reduce((nearest, level) =>
    Math.abs(STABILIZE_LEVELS[level] - strength) <
    Math.abs(STABILIZE_LEVELS[nearest] - strength)
      ? level
      : nearest
  )
}

export const stabilizedAsset = (project: Project, clip: Clip) => {
  const asset =
    (clip.reversed && project.assets[clip.reversed.assetId]) ||
    project.assets[clip.assetId]
  return asset?.kind === 'video' ? asset : undefined
}

export const canStabilize = (project: Project, clip: Clip) =>
  stabilizedAsset(project, clip) !== undefined

export const setClipStabilization = (
  project: Project,
  clipId: string,
  strength: number | null
): Project => {
  const next = Math.round(clamp(strength ?? 0, 0, 1) * 100) / 100
  const target = project.clips.find((clip) => clip.id === clipId)
  if (!target || (target.stabilize?.strength ?? 0) === next) return project
  if (next > 0 && !canStabilize(project, target)) return project
  const stabilize = next > 0 ? { strength: next } : null
  return {
    ...project,
    clips: project.clips.map((clip) =>
      clip === target ? { ...clip, stabilize } : clip
    ),
  }
}

export const stabilizationKey = (assetId: string, strength: number) =>
  `${assetId}.stab${STABILIZATION_VERSION}-${Math.round(strength * 100)}`

export const stabilizationFileName = (key: string, estimator: string) =>
  `${key}-${estimator}-motion${MOTION_TRACK_VERSION}.json`

export const stabilizationTarget = (
  project: Project,
  clip: Clip
): StabilizationTarget | undefined => {
  const asset = stabilizedAsset(project, clip)
  const strength = clip.stabilize?.strength
  if (!asset || !strength) return undefined
  return { asset, strength, key: stabilizationKey(asset.id, strength) }
}

export const stabilizationTargets = (project: Project) => [
  ...new Map(
    project.clips.flatMap((clip) => {
      const target = stabilizationTarget(project, clip)
      return target ? [[target.key, target] as const] : []
    })
  ).values(),
]

export const pendingStabilizations = (
  project: Project,
  state: StabilizationState
) =>
  stabilizationTargets(project).filter(
    (target) =>
      !(target.key in state.uris) &&
      !state.unavailable.includes(target.asset.id)
  )
