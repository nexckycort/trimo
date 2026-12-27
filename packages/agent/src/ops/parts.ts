import { TextBox, TextStroke, type Asset } from '@trimo/core'
import { Schema } from 'effect'

export const Id = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{1,64}$/))
export const TimeUs = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
export const PublicMediaRef = Schema.Union([
  Schema.Struct({ assetId: Id }),
  Schema.Struct({ sticker: Schema.String }),
  Schema.Struct({ path: Schema.String }),
])
export const MediaRef = Schema.Union([
  ...PublicMediaRef.members,
  Schema.Struct({ upload: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)) }),
]).annotate({ identifier: 'MediaRef' })
export type WireMediaRef = typeof MediaRef.Type

export type EditContext = {
  media: (ref: WireMediaRef) => Asset | undefined
  newId: () => string
}

export const TransformPatch = Schema.Struct({
  x: Schema.optionalKey(Schema.Number),
  y: Schema.optionalKey(Schema.Number),
  scale: Schema.optionalKey(Schema.Number),
  rotation: Schema.optionalKey(Schema.Number),
  opacity: Schema.optionalKey(Schema.Number),
})

export const AudioCleanupFields = {
  noiseReduction: Schema.optionalKey(Schema.Number),
  enhanceVoice: Schema.optionalKey(Schema.Boolean),
}

export const AudioClipCleanupFields = {
  ...AudioCleanupFields,
  voice: Schema.optionalKey(Schema.Boolean),
  duck: Schema.optionalKey(
    Schema.NullOr(
      Schema.Struct({
        amountDb: Schema.optionalKey(Schema.Number),
        attackUs: Schema.optionalKey(TimeUs),
        releaseUs: Schema.optionalKey(TimeUs),
      })
    )
  ),
}

export const TextStyleFields = {
  size: Schema.optionalKey(Schema.Number),
  color: Schema.optionalKey(Schema.String),
  background: Schema.optionalKey(Schema.Boolean),
  box: Schema.optionalKey(Schema.NullOr(TextBox)),
  font: Schema.optionalKey(Schema.String),
  align: Schema.optionalKey(Schema.Literals(['left', 'center', 'right'])),
  shadow: Schema.optionalKey(Schema.Boolean),
  stroke: Schema.optionalKey(Schema.Union([TextStroke, Schema.Null])),
}
