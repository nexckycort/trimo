import { Schema } from 'effect'

const unit = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 }))
const time = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

export const VISUALIZER_MODES = ['spectrum', 'waveform'] as const

export const VisualizerParams = Schema.Struct({
  startUs: time,
  durationUs: Schema.Int.check(
    Schema.isBetween({ minimum: 500_000, maximum: 60_000_000 })
  ),
  sourceStartUs: time,
  mode: Schema.Literals(VISUALIZER_MODES),
  color: Schema.String.check(Schema.isPattern(/^#[0-9a-f]{6}$/i)),
  fps: Schema.Int.check(Schema.isBetween({ minimum: 24, maximum: 60 })),
  x: unit,
  y: unit,
  scale: Schema.Finite.check(Schema.isBetween({ minimum: 0.05, maximum: 4 })),
  ifRevision: Schema.optionalKey(Schema.Int),
})
