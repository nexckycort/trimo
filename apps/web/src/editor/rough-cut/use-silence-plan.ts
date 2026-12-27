import {
  type Clip,
  type Project,
  type SilenceScope,
  type SilenceParams,
  silenceReview,
  silenceWindows,
} from '@trimo/core'
import { useEffect, useState } from 'react'
import { editorStore } from '../editor-store'
import { measureEnergy, type SourceEnergy } from './measure'

type Result = { key: string; energies: Map<string, SourceEnergy> | 'failed' }

export const useSilencePlan = (
  project: Project,
  scope: SilenceScope,
  selected: Clip | undefined,
  params: SilenceParams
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
  return silenceReview(project, targets, energies, params)
}
