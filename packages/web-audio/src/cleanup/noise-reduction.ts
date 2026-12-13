import { Biquad } from './biquad.ts'
import {
  CONTROL_FRAMES,
  NOISE_ATTACK_MS,
  NOISE_CLOSED_DB,
  NOISE_DEPTH_DB,
  NOISE_ENVELOPE_MS,
  NOISE_FLOOR_MIN_POWER,
  NOISE_FLOOR_RISE_DB_PER_S,
  NOISE_MAX_SPLIT_RATIO,
  NOISE_OPEN_DB,
  NOISE_RELEASE_MS,
  NOISE_SPLITS_HZ,
  NOISE_WARMUP_MS,
} from './params.ts'

export const createNoiseReduction = (rate: number) => {
  const splits = NOISE_SPLITS_HZ.filter(
    (hz) => hz < rate * NOISE_MAX_SPLIT_RATIO
  )
  const bands = splits.length + 1
  const lowLeft = splits.map((hz) =>
    new Biquad().lowpass(rate, hz, Math.SQRT1_2)
  )
  const lowRight = splits.map((hz) =>
    new Biquad().lowpass(rate, hz, Math.SQRT1_2)
  )
  const bandLeft = new Float64Array(bands)
  const bandRight = new Float64Array(bands)
  const power = new Float64Array(bands)
  const floor = new Float64Array(bands).fill(Infinity)
  const goal = new Float64Array(bands).fill(1)
  const gain = new Float64Array(bands).fill(1)
  const step = new Float64Array(bands)
  const controlSeconds = CONTROL_FRAMES / rate
  const envelope = 1 - Math.exp(-1 / (rate * (NOISE_ENVELOPE_MS / 1000)))
  const attack = 1 - Math.exp(-controlSeconds / (NOISE_ATTACK_MS / 1000))
  const release = 1 - Math.exp(-controlSeconds / (NOISE_RELEASE_MS / 1000))
  const rise = 10 ** ((NOISE_FLOOR_RISE_DB_PER_S * controlSeconds) / 10)
  let depthDb = 0
  let phase = 0
  let warmup = Math.ceil((rate * (NOISE_WARMUP_MS / 1000)) / CONTROL_FRAMES)

  const control = () => {
    if (warmup > 0) {
      warmup--
      for (let band = 0; band < bands; band++)
        floor[band] = Math.max(NOISE_FLOOR_MIN_POWER, power[band]!)
      return
    }
    for (let band = 0; band < bands; band++) {
      const level = power[band]!
      const tracked = Math.max(
        NOISE_FLOOR_MIN_POWER,
        Math.min(level, floor[band]! * rise)
      )
      floor[band] = tracked
      const aboveDb = 10 * Math.log10(Math.max(level, 1e-30) / tracked)
      const open = Math.min(
        1,
        Math.max(
          0,
          (aboveDb - NOISE_CLOSED_DB) / (NOISE_OPEN_DB - NOISE_CLOSED_DB)
        )
      )
      const target = 10 ** (-(depthDb * (1 - open)) / 20)
      const previous = goal[band]!
      const next =
        previous + (target - previous) * (target > previous ? attack : release)
      goal[band] = next
      step[band] = (next - gain[band]!) / CONTROL_FRAMES
    }
  }

  return {
    setAmount(amount: number) {
      depthDb = NOISE_DEPTH_DB * amount
    },
    process(left: Float32Array, right: Float32Array, frames: number) {
      for (let i = 0; i < frames; i++) {
        let restLeft = left[i]!
        let restRight = right[i]!
        for (let split = 0; split < splits.length; split++) {
          const lowL = lowLeft[split]!.tick(restLeft)
          const lowR = lowRight[split]!.tick(restRight)
          bandLeft[split] = lowL
          bandRight[split] = lowR
          restLeft -= lowL
          restRight -= lowR
        }
        bandLeft[bands - 1] = restLeft
        bandRight[bands - 1] = restRight
        let outLeft = 0
        let outRight = 0
        for (let band = 0; band < bands; band++) {
          const bl = bandLeft[band]!
          const br = bandRight[band]!
          const mid = 0.5 * (bl + br)
          power[band]! += envelope * (mid * mid - power[band]!)
          const g = (gain[band]! += step[band]!)
          outLeft += g * bl
          outRight += g * br
        }
        left[i] = outLeft
        right[i] = outRight
        if (++phase === CONTROL_FRAMES) {
          phase = 0
          control()
        }
      }
    },
  }
}
