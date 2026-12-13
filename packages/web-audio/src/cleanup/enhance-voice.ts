import { Biquad } from './biquad.ts'
import {
  CONTROL_FRAMES,
  VOICE_ATTACK_MS,
  VOICE_HIGHPASS_HZ,
  VOICE_HIGHPASS_Q,
  VOICE_KNEE_DB,
  VOICE_MAKEUP_DB,
  VOICE_PRESENCE_DB,
  VOICE_PRESENCE_HZ,
  VOICE_PRESENCE_Q,
  VOICE_RATIO,
  VOICE_RELEASE_MS,
  VOICE_THRESHOLD_DB,
} from './params.ts'

export const createEnhanceVoice = (rate: number) => {
  const highLeft = new Biquad().highpass(
    rate,
    VOICE_HIGHPASS_HZ,
    VOICE_HIGHPASS_Q
  )
  const highRight = new Biquad().highpass(
    rate,
    VOICE_HIGHPASS_HZ,
    VOICE_HIGHPASS_Q
  )
  const presenceLeft = new Biquad().peaking(
    rate,
    VOICE_PRESENCE_HZ,
    VOICE_PRESENCE_Q,
    VOICE_PRESENCE_DB
  )
  const presenceRight = new Biquad().peaking(
    rate,
    VOICE_PRESENCE_HZ,
    VOICE_PRESENCE_Q,
    VOICE_PRESENCE_DB
  )
  const attack = 1 - Math.exp(-1 / (rate * (VOICE_ATTACK_MS / 1000)))
  const release = 1 - Math.exp(-1 / (rate * (VOICE_RELEASE_MS / 1000)))
  const slope = 1 - 1 / VOICE_RATIO
  const makeup = 10 ** (VOICE_MAKEUP_DB / 20)
  let level = 0
  let gain = makeup
  let step = 0
  let phase = 0

  const control = () => {
    const over = 20 * Math.log10(Math.max(level, 1e-9)) - VOICE_THRESHOLD_DB
    const reduction =
      2 * over < -VOICE_KNEE_DB
        ? 0
        : 2 * over <= VOICE_KNEE_DB
          ? (slope * (over + VOICE_KNEE_DB / 2) ** 2) / (2 * VOICE_KNEE_DB)
          : slope * over
    step = (makeup * 10 ** (-reduction / 20) - gain) / CONTROL_FRAMES
  }

  return {
    process(left: Float32Array, right: Float32Array, frames: number) {
      for (let i = 0; i < frames; i++) {
        const l = presenceLeft.tick(highLeft.tick(left[i]!))
        const r = presenceRight.tick(highRight.tick(right[i]!))
        const peak = Math.max(Math.abs(l), Math.abs(r))
        level += (peak - level) * (peak > level ? attack : release)
        gain += step
        left[i] = l * gain
        right[i] = r * gain
        if (++phase === CONTROL_FRAMES) {
          phase = 0
          control()
        }
      }
    },
  }
}
