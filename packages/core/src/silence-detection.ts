import type { TimeRange } from './remove-ranges.ts'

type DetectionOptions = { thresholdDbfs: number; minDurationUs: number }

export const createSilenceDetector = (
  options: DetectionOptions & { sampleRate: number; channels: number }
) => {
  const meter = createEnergyMeter(options)
  const tracker = quietTracker(options)
  const time = (frame: number) => Math.round((frame * 1e6) / options.sampleRate)
  return {
    add: (samples: Float32Array) => meter.add(samples),
    finish() {
      const { energies, windowFrames, frames } = meter.finish()
      energies.forEach((energy, index) =>
        tracker.window(time(index * windowFrames), energy)
      )
      return tracker.finish(time(frames))
    },
  }
}

export const createEnergyMeter = (options: {
  sampleRate: number
  channels: number
}) => {
  const windowFrames = Math.max(1, Math.round(options.sampleRate / 100))
  const energies: number[] = []
  let frames = 0
  let windowStart = 0
  let sum = 0
  const close = () => {
    energies.push(sum / ((frames - windowStart) * options.channels))
    sum = 0
    windowStart = frames
  }
  return {
    add(samples: Float32Array) {
      for (let i = 0; i < samples.length; i += options.channels) {
        for (let c = 0; c < options.channels; c++) sum += samples[i + c]! ** 2
        if (++frames - windowStart === windowFrames) close()
      }
    },
    finish() {
      if (frames > windowStart) close()
      return {
        energies: Float32Array.from(energies),
        windowFrames,
        windowUs: (windowFrames * 1e6) / options.sampleRate,
        frames,
      }
    },
  }
}

export const silencesFromEnergy = (
  energies: ArrayLike<number>,
  options: DetectionOptions & { windowUs: number; endUs?: number }
): TimeRange[] => {
  const tracker = quietTracker(options)
  Array.from(energies).forEach((energy, index) =>
    tracker.window(Math.round(index * options.windowUs), energy)
  )
  return tracker.finish(
    options.endUs ?? Math.round(energies.length * options.windowUs)
  )
}

export type MeasuredEnergy = {
  fromUs: number
  toUs: number
  windowUs: number
  energies: ArrayLike<number>
}

export const silencesInSource = (
  measured: MeasuredEnergy,
  options: DetectionOptions
): TimeRange[] =>
  silencesFromEnergy(measured.energies, {
    ...options,
    windowUs: measured.windowUs,
    endUs: measured.toUs - measured.fromUs,
  }).map((range) => ({
    startUs: range.startUs + measured.fromUs,
    endUs: range.endUs + measured.fromUs,
  }))

const quietTracker = (options: DetectionOptions) => {
  const threshold = 10 ** (options.thresholdDbfs / 10)
  const ranges: TimeRange[] = []
  let quietStart: number | undefined
  const close = (endUs: number) => {
    if (quietStart !== undefined && endUs - quietStart >= options.minDurationUs)
      ranges.push({ startUs: quietStart, endUs })
    quietStart = undefined
  }
  return {
    window(startUs: number, meanSquare: number) {
      if (meanSquare < threshold) quietStart ??= startUs
      else close(startUs)
    },
    finish(endUs: number) {
      close(endUs)
      return ranges
    },
  }
}
