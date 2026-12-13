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

export const cleanTransform = (value: {
  x?: number
  y?: number
  scale?: number
  rotation?: number
  opacity?: number
}) => ({
  ...(value.x !== undefined && { x: value.x }),
  ...(value.y !== undefined && { y: value.y }),
  ...(value.scale !== undefined && { scale: value.scale }),
  ...(value.rotation !== undefined && { rotation: value.rotation }),
  ...(value.opacity !== undefined && { opacity: value.opacity }),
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
