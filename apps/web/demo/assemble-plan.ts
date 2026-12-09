import { Schema } from 'effect'

const Placement = Schema.Struct({
  x: Schema.Number,
  y: Schema.Number,
  width: Schema.optional(Schema.Number),
  anchor: Schema.optional(Schema.Literals(['left', 'center'])),
})

const Text = Schema.Struct({
  text: Schema.String,
  start: Schema.Number,
  end: Schema.Number,
  template: Schema.String,
  size: Schema.Number,
  align: Schema.optional(Schema.Literals(['left', 'center'])),
  color: Schema.optional(Schema.String),
  animIn: Schema.optional(Schema.String),
  animOut: Schema.optional(Schema.String),
  at: Placement,
})

export const Plan = Schema.Struct({
  name: Schema.String,
  ratio: Schema.String,
  background: Schema.String,
  total: Schema.Number,
  clips: Schema.Array(
    Schema.Struct({ file: Schema.String, keep: Schema.Number })
  ),
  transitions: Schema.Array(
    Schema.Struct({ clip: Schema.Number, kind: Schema.String })
  ),
  music: Schema.String,
  overlays: Schema.Array(
    Schema.Struct({
      file: Schema.String,
      start: Schema.Number,
      end: Schema.Number,
      at: Placement,
    })
  ),
  texts: Schema.Array(Text),
  export: Schema.Struct({
    resolution: Schema.String,
    fps: Schema.String,
    quality: Schema.String,
    codec: Schema.String,
  }),
  out: Schema.Struct({
    video: Schema.String,
    project: Schema.String,
    shots: Schema.String,
  }),
})

export type Plan = typeof Plan.Type
export type PlanText = typeof Text.Type
export type PlanPlacement = typeof Placement.Type

export const readPlan = async (path: string) =>
  Schema.decodeUnknownSync(Plan)(await Bun.file(path).json())
