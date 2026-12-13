import { DEFAULT_RECORDER_PREFERENCES, RecorderPreferences } from '@trimo/core'
import { Option, Schema } from 'effect'

const RecorderSettings = Schema.Struct({
  facing: Schema.Literals(['front', 'back']),
  ...RecorderPreferences.fields,
})

export type RecorderSettings = typeof RecorderSettings.Type

export const DEFAULT_SETTINGS: RecorderSettings = {
  facing: 'front',
  ...DEFAULT_RECORDER_PREFERENCES,
}

const decode = Schema.decodeUnknownOption(
  Schema.fromJsonString(RecorderSettings)
)

export const decodeSettings = (json: string) =>
  Option.getOrElse(decode(json), () => DEFAULT_SETTINGS)

export const encodeSettings = (settings: RecorderSettings) =>
  JSON.stringify(settings)
