import {
  Background,
  CANVAS_RATIOS,
  ClipAnimationKind,
  Crop,
  EffectKind,
  FilterKind,
  TransitionKind,
  TEXT_TEMPLATES,
} from '@trimo/core'
import { Schema } from 'effect'
import { Id, MediaRef, TimeUs } from './ops/parts.ts'

const rangeFields = {
  id: Schema.optional(Id),
  media: Schema.optional(MediaRef),
  startUs: Schema.optional(TimeUs),
  inUs: Schema.optional(TimeUs),
  outUs: Schema.optional(TimeUs),
}
const mediaOrId = Schema.makeFilter(
  (item: { id?: string | undefined; media?: unknown }) =>
    item.id !== undefined || item.media !== undefined
)

export const ClipSpec = Schema.Struct({
  ...rangeFields,
  speed: Schema.optional(Schema.Number),
  volume: Schema.optional(Schema.Number),
  fadeInUs: Schema.optional(TimeUs),
  fadeOutUs: Schema.optional(TimeUs),
  filter: Schema.optional(Schema.Union([FilterKind, Schema.Null])),
  filterIntensity: Schema.optional(Schema.Number),
  effect: Schema.optional(Schema.Union([EffectKind, Schema.Null])),
  effectIntensity: Schema.optional(Schema.Number),
  crop: Schema.optional(Crop),
  flip: Schema.optional(Schema.Literals(['x', 'y'])),
  rotate90: Schema.optional(Schema.Boolean),
  fit: Schema.optional(Schema.Literals(['fit', 'fill'])),
  transform: Schema.optional(Schema.Record(Schema.String, Schema.Number)),
  animIn: Schema.optional(
    Schema.Union([
      Schema.Struct({
        kind: ClipAnimationKind,
        durationUs: Schema.optional(TimeUs),
      }),
      Schema.Null,
    ])
  ),
  animOut: Schema.optional(
    Schema.Union([
      Schema.Struct({
        kind: ClipAnimationKind,
        durationUs: Schema.optional(TimeUs),
      }),
      Schema.Null,
    ])
  ),
  transition: Schema.optional(
    Schema.Union([
      Schema.Struct({
        kind: TransitionKind,
        durationUs: Schema.optional(TimeUs),
      }),
      Schema.Null,
    ])
  ),
}).check(mediaOrId)

export const OverlaySpec = Schema.Struct({
  ...rangeFields,
  transform: Schema.optional(Schema.Record(Schema.String, Schema.Number)),
  volume: Schema.optional(Schema.Number),
  order: Schema.optional(Schema.Int),
}).check(mediaOrId)
export const TextSpec = Schema.Struct({
  id: Schema.optional(Id),
  text: Schema.String,
  startUs: TimeUs,
  endUs: Schema.optional(TimeUs),
  x: Schema.optional(Schema.Number),
  y: Schema.optional(Schema.Number),
  size: Schema.optional(Schema.Number),
  color: Schema.optional(Schema.String),
  font: Schema.optional(Schema.String),
  align: Schema.optional(Schema.Literals(['left', 'center', 'right'])),
  template: Schema.optional(
    Schema.Literals(TEXT_TEMPLATES.map((template) => template.id))
  ),
  rotation: Schema.optional(Schema.Number),
})
export const AudioSpec = Schema.Struct({
  ...rangeFields,
  track: Schema.optional(Schema.Int),
  volume: Schema.optional(Schema.Number),
  fadeInUs: Schema.optional(TimeUs),
  fadeOutUs: Schema.optional(TimeUs),
}).check(mediaOrId)
export const FilterSpec = Schema.Struct({
  id: Schema.optional(Id),
  kind: FilterKind,
  startUs: TimeUs,
  endUs: Schema.optional(TimeUs),
  intensity: Schema.optional(Schema.Number),
})
export const TimelineSpec = Schema.Struct({
  canvas: Schema.optional(
    Schema.Struct({
      ratio: Schema.optional(Schema.Literals(CANVAS_RATIOS)),
      background: Schema.optional(Background),
    })
  ),
  mainTrackMuted: Schema.optional(Schema.Boolean),
  clips: Schema.Array(ClipSpec),
  overlays: Schema.optional(Schema.Array(OverlaySpec)),
  texts: Schema.optional(Schema.Array(TextSpec)),
  audio: Schema.optional(Schema.Array(AudioSpec)),
  filters: Schema.optional(Schema.Array(FilterSpec)),
})
export type TimelineSpec = typeof TimelineSpec.Type
export const decodeTimelineSpec = Schema.decodeUnknownResult(TimelineSpec)
