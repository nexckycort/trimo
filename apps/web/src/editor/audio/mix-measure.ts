import {
  afterGain,
  type LoudRegion,
  loudnessGainDb,
  loudnessPlan,
  type LoudnessReading,
  type LoudnessTarget,
} from '@trimo/core'

export const MIX_RATE = 48_000
export const MIX_LIMIT_US = 30 * 60 * 1_000_000

export type MixCheck = LoudnessReading & {
  loudRegions: LoudRegion[]
}

export function estimateMix(measured: LoudnessReading, target: LoudnessTarget) {
  const plan = loudnessPlan(target)
  const gainDb = plan ? loudnessGainDb(measured, plan) : 0
  return {
    ...afterGain(measured, gainDb),
    gainDb,
    limitedByPeak:
      plan !== null &&
      measured.integratedLufs !== null &&
      plan.targetLufs - measured.integratedLufs - gainDb > 0.05,
  }
}
