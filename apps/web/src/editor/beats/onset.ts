const WINDOWS_PER_SECOND = 50
const HISTORY_WINDOWS = 50
const MIN_ENERGY = 2e-4
const SENSITIVITY = 1.5
const MIN_GAP_US = 300_000

export function createOnsetDetector() {
  const beatsUs: number[] = []
  const history = new Float64Array(HISTORY_WINDOWS)
  let total = 0
  let filled = 0
  let cursor = 0
  let frames = 0
  let energy = 0
  let windowStartUs = 0
  let lastBeatUs = -Infinity

  return {
    beatsUs,
    add(pcm: Float32Array, channels: number, rate: number, startUs: number) {
      const windowFrames = Math.ceil(rate / WINDOWS_PER_SECOND)
      for (let offset = 0; offset < pcm.length; offset += channels) {
        if (frames === 0)
          windowStartUs = Math.round(
            startUs + ((offset / channels) * 1e6) / rate
          )
        let sum = 0
        for (let channel = 0; channel < channels; channel++)
          sum += pcm[offset + channel]!
        energy += (sum / channels) ** 2
        if (++frames < windowFrames) continue
        const mean = energy / frames
        if (
          filled >= HISTORY_WINDOWS / 2 &&
          mean > MIN_ENERGY &&
          mean > (total / filled) * SENSITIVITY &&
          windowStartUs - lastBeatUs >= MIN_GAP_US
        ) {
          lastBeatUs = windowStartUs
          beatsUs.push(windowStartUs)
        }
        total += mean - history[cursor]!
        history[cursor] = mean
        cursor = (cursor + 1) % HISTORY_WINDOWS
        filled = Math.min(filled + 1, HISTORY_WINDOWS)
        frames = 0
        energy = 0
      }
    },
  }
}
