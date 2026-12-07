import { Effect, Schema } from 'effect'

const Signed = Schema.Finite.check(
  Schema.isBetween({ minimum: -1, maximum: 1 })
)

const Unit = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 }))

export const MAX_LUT_SIZE = 65

const added = (schema: typeof Signed) =>
  schema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0)))

export const Adjustments = Schema.Struct({
  brightness: Signed,
  contrast: Signed,
  saturation: Signed,
  exposure: added(Signed),
  highlights: added(Signed),
  shadows: added(Signed),
  temperature: Signed,
  tint: Signed,
  sharpen: added(Unit),
  fade: added(Unit),
  vignette: Signed,
})
export type Adjustments = typeof Adjustments.Type

export const Lut = Schema.Struct({
  id: Schema.String,
  uri: Schema.String,
  name: Schema.String,
  size: Schema.Int.check(
    Schema.isBetween({ minimum: 2, maximum: MAX_LUT_SIZE })
  ),
})
export type Lut = typeof Lut.Type

export const ClipLut = Schema.Struct({ lutId: Schema.String, intensity: Unit })
export type ClipLut = typeof ClipLut.Type

export const Chroma = Schema.Struct({
  color: Schema.String.check(Schema.isPattern(/^#[0-9a-f]{6}$/i)),
  similarity: Unit,
  smoothness: Unit,
  spill: Unit,
})
export type Chroma = typeof Chroma.Type

export const MaskShape = Schema.Literals(['circle', 'rect', 'heart', 'star'])
export type MaskShape = typeof MaskShape.Type

export const Mask = Schema.Struct({
  shape: MaskShape,
  feather: Unit,
  invert: Schema.Boolean,
})
export type Mask = typeof Mask.Type

export const BlendMode = Schema.Literals([
  'normal',
  'multiply',
  'screen',
  'overlay',
  'lighten',
  'darken',
])
export type BlendMode = typeof BlendMode.Type
