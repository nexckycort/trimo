import {
  EXPORT_FORMATS,
  LOUDNESS_TARGETS,
  MAX_SIZE_LIMIT_MEGABYTES,
  MIN_SIZE_LIMIT_MEGABYTES,
} from '@trimo/core'
import { Schema } from 'effect'
import { AgentExportSettings } from './headless.ts'

export const AgentExportOptions = Schema.Struct({
  ...AgentExportSettings.fields,
  format: Schema.optionalKey(Schema.Literals(EXPORT_FORMATS)),
  audioContainer: Schema.optionalKey(Schema.Literals(['m4a', 'wav'])),
  loudness: Schema.optionalKey(Schema.Literals(LOUDNESS_TARGETS)),
  maxSizeMb: Schema.optionalKey(
    Schema.Finite.check(
      Schema.isBetween({
        minimum: MIN_SIZE_LIMIT_MEGABYTES,
        maximum: MAX_SIZE_LIMIT_MEGABYTES,
      })
    )
  ),
  subtitles: Schema.optionalKey(Schema.Literals(['srt', 'vtt', 'both'])),
  gifWidth: Schema.optionalKey(
    Schema.Int.check(Schema.isBetween({ minimum: 64, maximum: 1280 }))
  ),
  gifFps: Schema.optionalKey(
    Schema.Finite.check(Schema.isBetween({ minimum: 1, maximum: 25 }))
  ),
})
