export const DEFAULT_SILENCE_DBFS = -45
export const DEFAULT_MIN_SILENCE_US = 250_000
const WINDOWS_PER_SECOND = 50

const dbfs = (power: number) =>
  power > 0 ? Math.round(1_000 * Math.log10(power)) / 100 : null

export const createSignalStats = (
  thresholdDbfs = DEFAULT_SILENCE_DBFS,
  minSilenceUs = DEFAULT_MIN_SILENCE_US
) => {
  const silencePower = 10 ** (thresholdDbfs / 10)
  const silence: { startUs: number; endUs: number }[] = []
  let sum = 0
  let peak = 0
  let samples = 0
  let windowFrames = 0
  let energy = 0
  let windowStartUs = 0
  let silenceStartUs: number | null = null
  let lastEndUs = 0

  const closeSilence = (endUs: number) => {
    if (silenceStartUs !== null && endUs - silenceStartUs >= minSilenceUs)
      silence.push({ startUs: silenceStartUs, endUs })
    silenceStartUs = null
  }

  const finishWindow = () => {
    if (windowFrames === 0) return
    if (energy / windowFrames >= silencePower) closeSilence(windowStartUs)
    else silenceStartUs ??= windowStartUs
    energy = 0
    windowFrames = 0
  }

  return {
    add(pcm: Float32Array, channels: number, rate: number, startUs: number) {
      if (startUs - lastEndUs > (2 * 1_000_000) / rate) {
        finishWindow()
        closeSilence(lastEndUs)
      }
      const frames = pcm.length / channels
      const perWindow = Math.ceil(rate / WINDOWS_PER_SECOND)
      samples += pcm.length
      for (let i = 0; i < frames; i += 1) {
        if (windowFrames === 0)
          windowStartUs = Math.round(startUs + (i * 1_000_000) / rate)
        let power = 0
        for (let channel = 0; channel < channels; channel += 1) {
          const amplitude = Math.abs(pcm[i * channels + channel] ?? 0)
          peak = Math.max(peak, amplitude)
          power += amplitude ** 2
        }
        sum += power
        energy += power / channels
        windowFrames += 1
        if (windowFrames >= perWindow) finishWindow()
      }
      lastEndUs = Math.round(startUs + (frames * 1_000_000) / rate)
    },
    finish() {
      finishWindow()
      closeSilence(lastEndUs)
      return {
        samples,
        rmsDbfs: dbfs(samples ? sum / samples : 0),
        samplePeakDbfs: dbfs(peak ** 2),
        silenceThresholdDbfs: thresholdDbfs,
        minSilenceUs,
        silence,
      }
    },
  }
}
