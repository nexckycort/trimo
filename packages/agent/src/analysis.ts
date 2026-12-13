import { Schema } from 'effect'

const TimeUs = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
export const MAX_ANALYSIS_US = 300_000_000
export const DEFAULT_ANALYSIS_US = 60_000_000
export const MAX_AUDIO_ANALYSIS_US = 14_400_000_000

export const ANALYSIS_KINDS = [
  'levels',
  'loudness',
  'silences',
  'beats',
  'shots',
] as const

export const TRANSCRIPT_LANGUAGES = [
  'auto',
  'es',
  'en',
  'pt',
  'fr',
  'de',
  'it',
  'ca',
] as const

export const AnalyzeMedia = Schema.Struct({
  assetId: Schema.String.check(Schema.isMinLength(1)),
  startUs: Schema.optionalKey(TimeUs),
  endUs: Schema.optionalKey(TimeUs),
  transcribe: Schema.optionalKey(Schema.Boolean),
  language: Schema.optionalKey(Schema.Literals(TRANSCRIPT_LANGUAGES)),
  kinds: Schema.optionalKey(
    Schema.Array(Schema.Literals(ANALYSIS_KINDS)).check(Schema.isMinLength(1))
  ),
  wholeAsset: Schema.optionalKey(Schema.Boolean),
  silenceThresholdDbfs: Schema.optionalKey(
    Schema.Finite.check(Schema.isBetween({ minimum: -90, maximum: -10 }))
  ),
  minSilenceUs: Schema.optionalKey(
    Schema.Int.check(Schema.isBetween({ minimum: 50_000, maximum: 60_000_000 }))
  ),
})
