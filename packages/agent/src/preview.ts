import { Schema } from 'effect'

export const MAX_CONTACT_FRAMES = 24

export const SOCIAL_PREVIEW_LAYOUTS = ['tiktok', 'reels', 'shorts'] as const
export const SocialPreviewLayout = Schema.Literals(SOCIAL_PREVIEW_LAYOUTS)
const SocialArea = Schema.Literals(['controls', 'caption'])

const TimeUs = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
export const PreviewSource = {
  assetId: Schema.optionalKey(Schema.String.check(Schema.isMinLength(1))),
  timesUs: Schema.optionalKey(
    Schema.Array(TimeUs).check(
      Schema.isMinLength(1),
      Schema.isMaxLength(MAX_CONTACT_FRAMES)
    )
  ),
  count: Schema.optionalKey(
    Schema.Int.check(
      Schema.isBetween({ minimum: 1, maximum: MAX_CONTACT_FRAMES })
    )
  ),
}

export const PreviewFrameResult = Schema.Struct({
  mime: Schema.Literals(['image/jpeg', 'image/png']),
  data: Schema.String,
  width: Schema.Int,
  height: Schema.Int,
  timeUs: Schema.Int,
  assetId: Schema.optionalKey(Schema.String),
  social: Schema.optionalKey(
    Schema.Struct({
      layout: SocialPreviewLayout,
      timeUs: Schema.Int,
      areas: Schema.Array(
        Schema.Struct({
          area: SocialArea,
          x: Schema.Number,
          y: Schema.Number,
          width: Schema.Number,
          height: Schema.Number,
        })
      ),
      warnings: Schema.Array(
        Schema.Struct({ textId: Schema.String, area: SocialArea })
      ),
    })
  ),
  frames: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        requestedUs: TimeUs,
        timeUs: Schema.NullOr(Schema.Int),
        x: Schema.Int,
        y: Schema.Int,
        width: Schema.Int,
        height: Schema.Int,
      })
    )
  ),
})
