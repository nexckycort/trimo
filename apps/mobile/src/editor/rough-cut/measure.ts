import type { Asset, MeasuredEnergy } from '@trimo/core'
import { TrimoEngine } from 'trimo-engine'

export type SourceEnergy = MeasuredEnergy | 'silent'

const MAX_CACHED = 8
const cache = new Map<string, SourceEnergy>()

export const measureEnergy = async (
  asset: Asset,
  fromUs: number,
  toUs: number
) => {
  const key = `${asset.uri}|${fromUs}|${toUs}`
  const cached = cache.get(key)
  if (cached) return cached
  const measured = await TrimoEngine.measureAudioEnergy(asset.uri, fromUs, toUs)
  const energy: SourceEnergy = measured.hasAudio
    ? {
        fromUs,
        toUs,
        windowUs: measured.windowUs,
        energies: measured.energies,
      }
    : 'silent'
  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value ?? '')
  cache.set(key, energy)
  return energy
}
