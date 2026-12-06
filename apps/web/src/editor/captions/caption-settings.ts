import { Option, Schema } from 'effect'

const Saved = Schema.Struct({
  layout: Schema.Literals(['singleLine', 'multiLine']),
  style: Schema.Literals(['classic', 'bold', 'clean']),
  language: Schema.Literals(['auto', 'es', 'en']),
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
  language: browserLanguage.startsWith('es')
    ? 'es'
    : browserLanguage.startsWith('en')
      ? 'en'
      : 'auto',
  placement: null,
})

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Saved))

export const decodeCaptionSettings = (
  json: string | null,
  fallback: CaptionSettings
): CaptionSettings =>
  json === null ? fallback : Option.getOrElse(decode(json), () => fallback)
