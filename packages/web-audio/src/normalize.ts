import {
  createLoudnessMeter,
  dbToGain,
  type LoudnessMeasurement,
  type LoudnessPlan,
  type LoudnessReading,
  loudnessGainDb,
} from '@trimo/core'
import { BLOCK_FRAMES } from './stretch.ts'

export type MixReader = (
  start: number,
  left: Float32Array,
  right: Float32Array
) => Promise<void>

export async function measureLoudness(
  read: MixReader,
  frames: number,
  rate: number,
  signal?: AbortSignal
): Promise<LoudnessMeasurement> {
  const { integratedLufs, truePeakDbtp } = await meterMix(read, frames, rate, {
    signal,
  })
  return { integratedLufs, truePeakDbtp }
}

export async function meterMix(
  read: MixReader,
  frames: number,
  rate: number,
  options: {
    signal?: AbortSignal | undefined
    onMomentary?: (lufs: number, endFrame: number) => void
    onProgress?: (percent: number) => void
  } = {}
): Promise<LoudnessReading> {
  const meter = createLoudnessMeter(2, rate, options.onMomentary)
  let progress = 0
  const left = new Float32Array(BLOCK_FRAMES)
  const right = new Float32Array(BLOCK_FRAMES)
  const interleaved = new Float32Array(2 * BLOCK_FRAMES)
  for (let start = 0; start < frames; start += BLOCK_FRAMES) {
    options.signal?.throwIfAborted()
    const count = Math.min(BLOCK_FRAMES, frames - start)
    // oxlint-disable-next-line eslint/no-await-in-loop -- Blocks must be read in order.
    await read(start, left.subarray(0, count), right.subarray(0, count))
    options.signal?.throwIfAborted()
    for (let i = 0; i < count; i++) {
      interleaved[2 * i] = left[i]!
      interleaved[2 * i + 1] = right[i]!
    }
    meter.add(interleaved.subarray(0, 2 * count))
    const percent = Math.floor(((start + count) * 100) / frames)
    if (percent > progress) {
      progress = percent
      options.onProgress?.(percent)
    }
  }
  return meter.finish()
}

export const normalizationGain = async (
  read: MixReader,
  frames: number,
  rate: number,
  plan: LoudnessPlan,
  signal?: AbortSignal
) => {
  const measured = await measureLoudness(read, frames, rate, signal)
  const gainDb = loudnessGainDb(measured, plan)
  return { measured, gainDb, gain: dbToGain(gainDb) }
}

export function applyGain(
  left: Float32Array,
  right: Float32Array,
  gain: number
) {
  if (gain === 1) return
  for (let i = 0; i < left.length; i++) {
    left[i] = left[i]! * gain
    right[i] = right[i]! * gain
  }
}
