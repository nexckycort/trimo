import { createEnhanceVoice } from './enhance-voice.ts'
import { createNoiseReduction } from './noise-reduction.ts'

export type CleanupSettings = { noiseReduction: number; enhance: boolean }

export const hasCleanup = (settings: CleanupSettings) =>
  settings.noiseReduction > 0 || settings.enhance

export const createCleanupChain = (rate: number) => {
  let noise: ReturnType<typeof createNoiseReduction> | undefined
  let voice: ReturnType<typeof createEnhanceVoice> | undefined
  return {
    configure(settings: CleanupSettings) {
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
    },
  }
}

export type CleanupChain = ReturnType<typeof createCleanupChain>
