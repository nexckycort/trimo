import { type ExportPreference, ExportPreferenceSchema } from '@trimo/core'
import { Option, Schema } from 'effect'

const decode = Schema.decodeUnknownOption(
  Schema.fromJsonString(ExportPreferenceSchema)
)

export const NO_PREFERENCE: ExportPreference = {}

export const decodeExportPreference = (json: string): ExportPreference =>
  Option.getOrElse(decode(json), () => NO_PREFERENCE)

export const encodeExportPreference = (preference: ExportPreference) =>
  JSON.stringify(preference)
