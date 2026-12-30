import type { VoiceProfile } from '@trimo/core'
import { Biquad } from './biquad.ts'
import { createEnhanceVoice } from './enhance-voice.ts'
import { createNoiseReduction } from './noise-reduction.ts'

export type CleanupSettings = {
  noiseReduction: number
  enhance: boolean
  voiceProfile?: VoiceProfile
}

export const hasCleanup = (settings: CleanupSettings) =>
  settings.noiseReduction > 0 || settings.enhance || !!settings.voiceProfile

export const createCleanupChain = (rate: number) => {
  let profile: VoiceProfile | undefined
  let filters: ReturnType<typeof createFilters> | undefined
  let noise: ReturnType<typeof createNoiseReduction> | undefined
  let voice: ReturnType<typeof createEnhanceVoice> | undefined
  return {
    configure(settings: CleanupSettings) {
      if (profile !== settings.voiceProfile) {
        profile = settings.voiceProfile
        filters = profile ? createFilters(rate, profile) : undefined
      }
      if (settings.noiseReduction > 0) {
        noise ??= createNoiseReduction(rate)
        noise.setAmount(settings.noiseReduction)
      } else noise = undefined
      if (!settings.enhance) voice = undefined
      else voice ??= createEnhanceVoice(rate)
    },
    process(left: Float32Array, right: Float32Array, frames: number) {
      noise?.process(left, right, frames)
      voice?.process(left, right, frames)
      if (filters)
        for (let frame = 0; frame < frames; frame++) {
          left[frame] = filters.left(left[frame]!)
          right[frame] = filters.right(right[frame]!)
        }
    },
  }
}

export type CleanupChain = ReturnType<typeof createCleanupChain>

const createFilters = (rate: number, profile: VoiceProfile) => {
  const channel = () => {
    const high = new Biquad().highpass(rate, profile.highpass, Math.SQRT1_2)
    const low = new Biquad().lowpass(
      rate,
      Math.min(rate * 0.45, profile.lowpass),
      Math.SQRT1_2
    )
    const peak = new Biquad().peaking(
      rate,
      Math.min(rate * 0.42, profile.peak),
      0.85,
      profile.gainDb
    )
    return (sample: number) => {
      const x = peak.tick(high.tick(sample))
      return low.tick(
        profile.drive
          ? (x * (1 + profile.drive * 0.35)) / (1 + profile.drive * Math.abs(x))
          : x
      )
    }
  }
  return { left: channel(), right: channel() }
}
