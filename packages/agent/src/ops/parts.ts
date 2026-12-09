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
