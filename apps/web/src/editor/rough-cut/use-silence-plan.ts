import {
  type Clip,
  DEFAULT_SILENCE_MIN_US,
  DEFAULT_SILENCE_PADDING_US,
  DEFAULT_SILENCE_THRESHOLD_DBFS,
  type Project,
  silencePlan,
  silencesInSource,
  silenceWindows,
} from '@trimo/core'
import { useEffect, useState } from 'react'
import { editorStore } from '../editor-store'
import { measureEnergy, type SourceEnergy } from './measure'

export type Scope = 'clip' | 'all'
export type Params = {
  thresholdDbfs: number
  minDurationUs: number
  paddingUs: number
}

export const DEFAULT_PARAMS: Params = {
  thresholdDbfs: DEFAULT_SILENCE_THRESHOLD_DBFS,
  minDurationUs: DEFAULT_SILENCE_MIN_US,
  paddingUs: DEFAULT_SILENCE_PADDING_US,
}

type Result = { key: string; energies: Map<string, SourceEnergy> | 'failed' }

export const useSilencePlan = (
  project: Project,
  scope: Scope,
  selected: Clip | undefined,
  params: Params
) => {
  const targets = (
    scope === 'clip' ? (selected ? [selected] : []) : project.clips
  ).filter((clip) => project.assets[clip.assetId]?.kind === 'video')
  const key = JSON.stringify(silenceWindows(targets))
  const [result, setResult] = useState<Result | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const { assets } = editorStore.state.history.present
    const done = (energies: Result['energies']) => {
      if (!controller.signal.aborted) setResult({ key, energies })
    }
    const windows: ReturnType<typeof silenceWindows> = JSON.parse(key)
    void Promise.all(
      windows.map(async ({ assetId, fromUs, toUs }) => {
        const asset = assets[assetId]
        if (!asset) throw new Error('Missing asset')
        return [
          assetId,
          await measureEnergy(asset, fromUs, toUs, controller.signal),
        ] as const
      })
    ).then(
      (entries) => done(new Map(entries)),
      () => done('failed')
    )
    return () => controller.abort()
  }, [key])

  const energies = result?.key === key ? result.energies : null
  const measured = energies === 'failed' ? null : energies
  const silences = measured
    ? Object.fromEntries(
        Array.from(measured, ([assetId, energy]) => [
          assetId,
          energy === 'silent'
            ? []
            : silencesInSource(energy, {
                thresholdDbfs: params.thresholdDbfs,
                minDurationUs: params.minDurationUs,
              }),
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
