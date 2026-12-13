import type { Asset, MeasuredEnergy } from '@trimo/core'
import { readFile } from '@/storage/opfs'
import type { EnergyRequest, EnergyResponse } from './energy.worker'

export type SourceEnergy = MeasuredEnergy | 'silent'

const cache = new Map<string, SourceEnergy>()

export const measureEnergy = async (
  asset: Asset,
  fromUs: number,
  toUs: number,
  signal: AbortSignal
) => {
  const file = await readFile(asset.uri)
  signal.throwIfAborted()
  if (!file) throw new Error('Source file unavailable')
  const key = `${asset.uri}|${file.size}|${file.lastModified}|${fromUs}|${toUs}`
  const cached = cache.get(key)
  if (cached) return cached
  const worker = new Worker(new URL('./energy.worker.ts', import.meta.url), {
    type: 'module',
  })
  try {
    const measured = await new Promise<SourceEnergy>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), {
        once: true,
      })
      worker.addEventListener(
        'message',
        ({ data }: MessageEvent<EnergyResponse>) => {
          if ('failed' in data) reject(new Error('Could not read the audio'))
          else if ('silent' in data) resolve('silent')
          else resolve({ ...data, fromUs, toUs })
        },
        { once: true }
      )
      worker.addEventListener('error', () => reject(new Error('Worker')), {
        once: true,
      })
      worker.postMessage({ file, fromUs, toUs } satisfies EnergyRequest, [])
    })
    cache.set(key, measured)
    return measured
  } finally {
    worker.terminate()
  }
}
