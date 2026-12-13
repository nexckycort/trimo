export type LoudnessTarget = 'off' | 'streaming' | 'podcast' | 'broadcast'

export const LOUDNESS_TARGETS: readonly LoudnessTarget[] = [
  'off',
  'streaming',
  'podcast',
  'broadcast',
]

export type LoudnessPlan = { targetLufs: number; ceilingDbtp: number }

export type LoudnessMeasurement = {
  integratedLufs: number | null
  truePeakDbtp: number | null
}

export const TRUE_PEAK_CEILING_DBTP = -1

const TARGET_LUFS = { streaming: -14, podcast: -16, broadcast: -23 }

export const loudnessPlan = (target: LoudnessTarget): LoudnessPlan | null =>
  target === 'off'
    ? null
    : { targetLufs: TARGET_LUFS[target], ceilingDbtp: TRUE_PEAK_CEILING_DBTP }

export const loudnessGainDb = (
  measured: LoudnessMeasurement,
  plan: LoudnessPlan
) => {
  if (measured.integratedLufs === null) return 0
  const wanted = plan.targetLufs - measured.integratedLufs
  if (measured.truePeakDbtp === null) return wanted
  return Math.min(wanted, plan.ceilingDbtp - measured.truePeakDbtp)
}

export const dbToGain = (db: number) => 10 ** (db / 20)

export const afterGain = (
  measured: LoudnessMeasurement,
  gainDb: number
): LoudnessMeasurement => ({
  integratedLufs:
    measured.integratedLufs === null ? null : measured.integratedLufs + gainDb,
  truePeakDbtp:
    measured.truePeakDbtp === null ? null : measured.truePeakDbtp + gainDb,
})
