import { Schema } from 'effect'

const TimeUs = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
export const MAX_ANALYSIS_US = 300_000_000
export const DEFAULT_ANALYSIS_US = 60_000_000

export const AnalyzeMedia = Schema.Struct({
  assetId: Schema.String.check(Schema.isMinLength(1)),
  startUs: Schema.optionalKey(TimeUs),
  endUs: Schema.optionalKey(TimeUs),
})
