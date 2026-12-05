import type { ExportPreference } from '@trimo/core'
import { Option, Schema } from 'effect'

const SavedPreference = Schema.Struct({
  shortSide: Schema.optionalKey(Schema.Finite),
  fps: Schema.optionalKey(Schema.Finite),
  codec: Schema.optionalKey(Schema.Literals(['h264', 'hevc'])),
  quality: Schema.optionalKey(
    Schema.Literals(['smaller', 'recommended', 'higher'])
  ),
})

const decode = Schema.decodeUnknownOption(
  Schema.fromJsonString(SavedPreference)
)

export const NO_PREFERENCE: ExportPreference = {}

export const decodeExportPreference = (json: string): ExportPreference =>
  Option.getOrElse(decode(json), () => NO_PREFERENCE)

export const encodeExportPreference = (preference: ExportPreference) =>
  JSON.stringify(preference)
