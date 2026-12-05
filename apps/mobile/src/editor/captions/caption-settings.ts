import { Option, Schema } from 'effect'

const CaptionSettings = Schema.Struct({
  layout: Schema.Literals(['singleLine', 'multiLine']),
  style: Schema.Literals(['classic', 'bold', 'clean']),
})

export type CaptionSettings = typeof CaptionSettings.Type

export const DEFAULT_CAPTION_SETTINGS: CaptionSettings = {
  layout: 'singleLine',
  style: 'classic',
}

const decode = Schema.decodeUnknownOption(
  Schema.fromJsonString(CaptionSettings)
)

export const decodeCaptionSettings = (json: string) =>
  Option.getOrElse(decode(json), () => DEFAULT_CAPTION_SETTINGS)

export const encodeCaptionSettings = (settings: CaptionSettings) =>
  JSON.stringify(settings)
