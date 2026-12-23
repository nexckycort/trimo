import type { Project } from '@trimo/core'
import { useEffect } from 'react'
import { useSharedValue } from 'react-native-reanimated'
import { ensureWaveforms, useWaveforms } from './waveform-store'

export const useAudioWaveforms = (project: Project) => {
  const clips = project.audioClips
  const assets = project.assets
  const levels = useSharedValue<Record<string, Uint8Array[]>>({})
  const assetIds = [...new Set(clips.map((clip) => clip.assetId))]
    .sort()
    .join('\n')

  useEffect(() => {
    ensureWaveforms(clips.flatMap((clip) => assets[clip.assetId] ?? []))
  }, [clips, assets])

  useEffect(() => {
    const ids = assetIds.split('\n')
    let shown = 0
    const show = (ready: Record<string, Uint8Array[]>) => {
      const found = ids.filter((id) => ready[id])
      if (found.length === shown) return
      shown = found.length
      levels.set(Object.fromEntries(found.map((id) => [id, ready[id]!])))
    }
    show(useWaveforms.getState().levels)
    return useWaveforms.subscribe((state) => show(state.levels))
  }, [assetIds, levels])

  return levels
}
