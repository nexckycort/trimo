import { FFT_SIZE } from './fft.ts'

const LOW_HZ = 40
const HIGH_HZ = 16_000
const FLOOR_DB = -70
const CEILING_DB = -6

export const spectrumLevels = (
  magnitudes: Float32Array,
  sampleRate: number,
  bands: number,
  previous: Float32Array
) => {
  const top = Math.min(HIGH_HZ, sampleRate * 0.45)
  const hertzPerBin = sampleRate / FFT_SIZE
  return Float32Array.from({ length: bands }, (_, band) => {
    const from = Math.max(
      1,
      Math.round((LOW_HZ * (top / LOW_HZ) ** (band / bands)) / hertzPerBin)
    )
    const to = Math.max(
      from + 1,
      Math.round(
        (LOW_HZ * (top / LOW_HZ) ** ((band + 1) / bands)) / hertzPerBin
      )
    )
    const peak = magnitudes
      .subarray(from, to)
      .reduce((a, b) => Math.max(a, b), 0)
    const db = 20 * Math.log10(Math.max(peak, 1e-9))
    const level = Math.min(
      1,
      Math.max(0, (db - FLOOR_DB) / (CEILING_DB - FLOOR_DB))
    )
    return Math.max(level, (previous[band] ?? 0) * 0.82)
  })
}

export const waveformLevels = (
  samples: Float32Array,
  start: number,
  length: number,
  columns: number
) =>
  Float32Array.from({ length: columns }, (_, column) => {
    const from = start + Math.floor((column * length) / columns)
    const to = start + Math.floor(((column + 1) * length) / columns)
    let peak = 0
    for (let index = from; index < to; index++)
      peak = Math.max(peak, Math.abs(samples[index] ?? 0))
    return Math.sqrt(Math.min(1, peak))
  })

export type Bar = { x: number; y: number; width: number; height: number }

const even = (value: number) => value - (value % 2)

export const barRects = (
  levels: Float32Array,
  mode: 'spectrum' | 'waveform',
  width: number,
  height: number
): Bar[] => {
  const slot = width / levels.length
  const barWidth = Math.max(
    2,
    even(Math.floor(slot * (mode === 'spectrum' ? 0.72 : 0.6)))
  )
  const span = Math.floor(height * 0.9)
  return Array.from(levels, (level, index) => {
    const barHeight = Math.max(
      mode === 'spectrum' ? 2 : 4,
      even(Math.round(level * span))
    )
    return {
      x: even(Math.floor(index * slot + (slot - barWidth) / 2)),
      y:
        mode === 'spectrum'
          ? even(Math.floor(height * 0.95)) - barHeight
          : even(Math.floor((height - barHeight) / 2)),
      width: barWidth,
      height: barHeight,
    }
  })
}
