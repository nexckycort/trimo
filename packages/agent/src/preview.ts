import { Schema } from 'effect'

export const MAX_CONTACT_FRAMES = 24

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
