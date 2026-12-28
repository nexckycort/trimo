import { CAPTION_STYLE_IDS } from '@trimo/core'
import { Option, Schema } from 'effect'
import { CAPTION_LANGUAGES } from './whisper-protocol'

const Saved = Schema.Struct({
  layout: Schema.Literals(['singleLine', 'multiLine']),
  style: Schema.Literals(CAPTION_STYLE_IDS),
  language: Schema.Literals(CAPTION_LANGUAGES),
  placement: Schema.NullOr(
    Schema.Struct({
      x: Schema.Finite,
      y: Schema.Finite,
      size: Schema.Finite,
      rotation: Schema.Finite,
    })
  ),
})

export type CaptionSettings = typeof Saved.Type

export const defaultCaptionSettings = (
  browserLanguage: string
): CaptionSettings => ({
  layout: 'singleLine',
  style: 'classic',
  language:
    CAPTION_LANGUAGES.find(
      (id) => id !== 'auto' && browserLanguage.startsWith(id)
    ) ?? 'auto',
  placement: null,
})

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Saved))

export const decodeCaptionSettings = (
  json: string | null,
  fallback: CaptionSettings
): CaptionSettings =>
  json === null ? fallback : Option.getOrElse(decode(json), () => fallback)
