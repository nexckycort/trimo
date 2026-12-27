import type { Clip, Project } from './project.ts'
import {
  DEFAULT_SILENCE_MIN_US,
  DEFAULT_SILENCE_PADDING_US,
  DEFAULT_SILENCE_THRESHOLD_DBFS,
  silencePlan,
} from './silence-cuts.ts'
import { type MeasuredEnergy, silencesInSource } from './silence-detection.ts'

export type SilenceScope = 'clip' | 'all'
export type SilenceParams = {
  thresholdDbfs: number
  minDurationUs: number
  paddingUs: number
}

export const DEFAULT_SILENCE_PARAMS: SilenceParams = {
  thresholdDbfs: DEFAULT_SILENCE_THRESHOLD_DBFS,
  minDurationUs: DEFAULT_SILENCE_MIN_US,
  paddingUs: DEFAULT_SILENCE_PADDING_US,
}

export const silenceReview = (
  project: Project,
  targets: readonly Clip[],
  energies: ReadonlyMap<string, MeasuredEnergy | 'silent'> | 'failed' | null,
  params: SilenceParams
) => {
  const measured = energies === 'failed' ? null : energies
  const silences = measured
    ? Object.fromEntries(
        Array.from(measured, ([assetId, energy]) => [
          assetId,
          energy === 'silent' ? [] : silencesInSource(energy, params),
        ])
      )
    : null
  const clipIds = targets.map((clip) => clip.id)
  return {
    status: energies === 'failed' ? 'failed' : measured ? 'ready' : 'listening',
    silences,
    clipIds,
    plan: silences
      ? silencePlan(project, { silences, paddingUs: params.paddingUs, clipIds })
      : null,
    silent:
      measured !== null &&
      measured.size > 0 &&
      Array.from(measured.values()).every((energy) => energy === 'silent'),
  } as const
}
