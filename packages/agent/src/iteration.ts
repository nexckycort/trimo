import { Schema } from 'effect'

const time = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const unit = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 }))
const id = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(128))
const checkpointName = Schema.Trimmed.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(80)
)
export const CheckpointRequest = Schema.Struct({
  name: checkpointName,
  ifRevision: Schema.optionalKey(Schema.Int),
})
const range = { startUs: time, endUs: time }
const sampling = {
  ...range,
  frames: Schema.optionalKey(
    Schema.Int.check(Schema.isBetween({ minimum: 2, maximum: 24 }))
  ),
  maxSize: Schema.optionalKey(
    Schema.Int.check(Schema.isBetween({ minimum: 64, maximum: 480 }))
  ),
}
const optionalRange = {
  startUs: Schema.optionalKey(time),
  endUs: Schema.optionalKey(time),
}
export const iterationSchemas = {
  inspect_motion: Schema.Struct(sampling),
  contact_sheet: Schema.Struct(sampling),
  inspect_colors: Schema.Struct(sampling),
  detect_black_frames: Schema.Struct({
    ...sampling,
    threshold: Schema.optionalKey(unit),
  }),
  inspect_keyframes: Schema.Struct({
    ...optionalRange,
    layerId: Schema.optionalKey(id),
  }),
  inspect_layout: Schema.Struct(optionalRange),
  validate_project: Schema.Struct({}),
  inspect_audio: Schema.Struct(range),
  detect_beats: Schema.Struct(range),
  compare_revisions: Schema.Struct({
    before: checkpointName,
    after: checkpointName,
  }),
  get_feedback: Schema.Struct({
    includeResolved: Schema.optionalKey(Schema.Boolean),
  }),
  add_feedback: Schema.Struct({
    text: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(4000)),
    timeUs: time,
    layerId: Schema.optionalKey(id),
    region: Schema.optionalKey(
      Schema.Struct({ x: unit, y: unit, width: unit, height: unit })
    ),
  }),
  resolve_feedback: Schema.Struct({ id, resolved: Schema.Boolean }),
} as const
export type IterationTool = keyof typeof iterationSchemas
