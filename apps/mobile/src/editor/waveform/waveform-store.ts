import type { Asset } from '@trimo/core'
import { Directory, File, Paths } from 'expo-file-system'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { backgroundJobs } from '@/lib/job-queue'
import { reportAndReturn } from '@/lib/nexo'
import {
  addEnergies,
  chunkRanges,
  peakCount,
  peakLevels,
  toPeaks,
} from './peaks'

export const useWaveforms = create<{
  levels: Record<string, Uint8Array[]>
}>()(() => ({ levels: {} }))

const requested = new Set<string>()

export const ensureWaveforms = (assets: readonly Asset[]) =>
  assets
    .filter((asset) => !requested.has(asset.id))
    .forEach((asset) => {
      requested.add(asset.id)
      void load(asset).catch(reportAndReturn('audio-waveform', null))
    })

const load = async (asset: Asset) => {
  const file = new File(Paths.document, 'proxies', `${asset.id}.peaks`)
  const cached =
    file.exists && file.size === peakCount(asset.durationUs)
      ? await file.bytes().catch(() => null)
      : null
  const peaks = cached ?? (await measure(asset))
  if (!peaks) return
  useWaveforms.setState((state) => ({
    levels: { ...state.levels, [asset.id]: peakLevels(peaks) },
  }))
  if (cached) return
  new Directory(Paths.document, 'proxies').create({
    intermediates: true,
    idempotent: true,
  })
  await file.write(peaks)
}

const measure = async (asset: Asset) => {
  const energies = new Float32Array(peakCount(asset.durationUs))
  for (const range of chunkRanges(asset.durationUs)) {
    // oxlint-disable-next-line no-await-in-loop -- a job per chunk lets user work and playback in between
    const measured = await backgroundJobs.run('preview', () =>
      TrimoEngine.measureAudioEnergy(asset.uri, range.fromUs, range.toUs)
    )
    if (!measured.hasAudio) return null
    addEnergies(energies, measured, range.fromUs)
  }
  return toPeaks(energies)
}
