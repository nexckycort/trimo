import { CAPTION_STYLE_IDS } from '@trimo/core'
import { Option, Schema } from 'effect'

const Saved = Schema.Struct({
  layout: Schema.Literals(['singleLine', 'multiLine']),
  style: Schema.Literals(CAPTION_STYLE_IDS),
  placement: Schema.optionalKey(
    Schema.NullOr(
      Schema.Struct({
        x: Schema.Finite,
        y: Schema.Finite,
        size: Schema.Finite,
        rotation: Schema.Finite,
      })
    )
  ),
})

export type CaptionSettings = Required<typeof Saved.Type>

export const DEFAULT_CAPTION_SETTINGS: CaptionSettings = {
  layout: 'singleLine',
  style: 'classic',
  placement: null,
}

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Saved))

export const decodeCaptionSettings = (json: string): CaptionSettings =>
  Option.match(decode(json), {
    onNone: () => DEFAULT_CAPTION_SETTINGS,
    onSome: (saved) => ({ placement: null, ...saved }),
  })

export const encodeCaptionSettings = (settings: CaptionSettings) =>
  JSON.stringify(settings)
