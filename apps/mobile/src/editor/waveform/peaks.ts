export const PEAK_US = 20_000
export const MIP_FACTOR = 4
export const CHUNK_US = 60_000_000

const QUIETEST_FULL_SCALE = 0.02
const REFERENCE_PERCENTILE = 0.98
const LOUDNESS_CURVE = 0.7

export const peakCount = (durationUs: number) => Math.ceil(durationUs / PEAK_US)

export const chunkRanges = (durationUs: number) =>
  Array.from({ length: Math.ceil(durationUs / CHUNK_US) }, (_, index) => ({
    fromUs: index * CHUNK_US,
    toUs: Math.min((index + 1) * CHUNK_US, durationUs),
  }))

export const addEnergies = (
  target: Float32Array,
  measured: { windowUs: number; energies: readonly number[] },
  fromUs: number
) =>
  measured.energies.forEach((energy, index) => {
    const peak = Math.floor(
      (fromUs + (index + 0.5) * measured.windowUs) / PEAK_US
    )
    if (peak < target.length) target[peak] = Math.max(target[peak]!, energy)
  })

export const toPeaks = (energies: Float32Array) => {
  const amplitudes = energies.map(Math.sqrt)
  const reference = Math.max(
    amplitudes.slice().sort()[
      Math.floor((amplitudes.length - 1) * REFERENCE_PERCENTILE)
    ] ?? 0,
    QUIETEST_FULL_SCALE
  )
  return Uint8Array.from(amplitudes, (amplitude) =>
    Math.round(255 * Math.min(1, amplitude / reference) ** LOUDNESS_CURVE)
  )
}

export const peakLevels = (peaks: Uint8Array): Uint8Array[] =>
  peaks.length <= MIP_FACTOR
    ? [peaks]
    : [
        peaks,
        ...peakLevels(
          Uint8Array.from(
            { length: Math.ceil(peaks.length / MIP_FACTOR) },
            (_, index) =>
              Math.max(
                ...peaks.subarray(index * MIP_FACTOR, (index + 1) * MIP_FACTOR)
              )
          )
        ),
      ]
