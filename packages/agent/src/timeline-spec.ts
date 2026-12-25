import {
  Adjustments,
  Background,
  BlendMode,
  CANVAS_RATIOS,
  Chroma,
  ClipAnimationKind,
  Crop,
  EffectKind,
  FilterKind,
  Mask,
  TextAnimation,
  TextBox,
  TextLoop,
  TextStroke,
  TransitionKind,
  TEXT_TEMPLATES,
} from '@trimo/core'
import { Schema } from 'effect'
import {
  AudioCleanupFields,
  AudioClipCleanupFields,
  Id,
  MediaRef,
  TimeUs,
} from './ops/parts.ts'

const rangeFields = {
  id: Schema.optionalKey(Id),
  media: Schema.optionalKey(MediaRef),
  startUs: Schema.optionalKey(TimeUs),
  inUs: Schema.optionalKey(TimeUs),
  outUs: Schema.optionalKey(TimeUs),
}
const mediaOrId = Schema.makeFilter(
  (item: { id?: string | undefined; media?: unknown }) =>
    item.id !== undefined || item.media !== undefined
)

export const ClipSpec = Schema.Struct({
  ...rangeFields,
  speed: Schema.optionalKey(Schema.Number),
  volume: Schema.optionalKey(Schema.Number),
  fadeInUs: Schema.optionalKey(TimeUs),
  fadeOutUs: Schema.optionalKey(TimeUs),
  ...AudioCleanupFields,
  filter: Schema.optionalKey(Schema.Union([FilterKind, Schema.Null])),
  filterIntensity: Schema.optionalKey(Schema.Number),
  effect: Schema.optionalKey(Schema.Union([EffectKind, Schema.Null])),
  effectIntensity: Schema.optionalKey(Schema.Number),
  adjust: Schema.optionalKey(Adjustments),
  mask: Schema.optionalKey(Schema.NullOr(Mask)),
  crop: Schema.optionalKey(Crop),
  flip: Schema.optionalKey(Schema.Literals(['x', 'y'])),
  rotate90: Schema.optionalKey(Schema.Boolean),
  fit: Schema.optionalKey(Schema.Literals(['fit', 'fill'])),
  transform: Schema.optionalKey(Schema.Record(Schema.String, Schema.Number)),
  animIn: Schema.optionalKey(
    Schema.Union([
      Schema.Struct({
        kind: ClipAnimationKind,
        durationUs: Schema.optionalKey(TimeUs),
      }),
      Schema.Null,
    ])
  ),
  animOut: Schema.optionalKey(
    Schema.Union([
      Schema.Struct({
        kind: ClipAnimationKind,
        durationUs: Schema.optionalKey(TimeUs),
      }),
      Schema.Null,
    ])
  ),
  transition: Schema.optionalKey(
    Schema.Union([
      Schema.Struct({
        kind: TransitionKind,
        durationUs: Schema.optionalKey(TimeUs),
      }),
      Schema.Null,
    ])
  ),
}).check(mediaOrId)

export const OverlaySpec = Schema.Struct({
  ...rangeFields,
  transform: Schema.optionalKey(Schema.Record(Schema.String, Schema.Number)),
  volume: Schema.optionalKey(Schema.Number),
  order: Schema.optionalKey(Schema.Int),
  blend: Schema.optionalKey(BlendMode),
  chroma: Schema.optionalKey(Schema.NullOr(Chroma)),
  mask: Schema.optionalKey(Schema.NullOr(Mask)),
  adjust: Schema.optionalKey(Adjustments),
}).check(mediaOrId)
export const TextSpec = Schema.Struct({
  id: Schema.optionalKey(Id),
  text: Schema.String,
  startUs: TimeUs,
  endUs: Schema.optionalKey(TimeUs),
  x: Schema.optionalKey(Schema.Number),
  y: Schema.optionalKey(Schema.Number),
  size: Schema.optionalKey(Schema.Number),
  color: Schema.optionalKey(Schema.String),
  background: Schema.optionalKey(Schema.Boolean),
  font: Schema.optionalKey(Schema.String),
  align: Schema.optionalKey(Schema.Literals(['left', 'center', 'right'])),
  template: Schema.optionalKey(
    Schema.Literals(TEXT_TEMPLATES.map((template) => template.id))
  ),
  rotation: Schema.optionalKey(Schema.Number),
  box: Schema.optionalKey(Schema.NullOr(TextBox)),
  stroke: Schema.optionalKey(Schema.NullOr(TextStroke)),
  shadow: Schema.optionalKey(Schema.Boolean),
  animIn: Schema.optionalKey(TextAnimation),
  animOut: Schema.optionalKey(TextAnimation),
  animLoop: Schema.optionalKey(TextLoop),
})
export const AudioSpec = Schema.Struct({
  ...rangeFields,
  track: Schema.optionalKey(Schema.Int),
  volume: Schema.optionalKey(Schema.Number),
  fadeInUs: Schema.optionalKey(TimeUs),
  fadeOutUs: Schema.optionalKey(TimeUs),
  ...AudioClipCleanupFields,
}).check(mediaOrId)
export const FilterSpec = Schema.Struct({
  id: Schema.optionalKey(Id),
  kind: FilterKind,
  startUs: TimeUs,
  endUs: Schema.optionalKey(TimeUs),
  intensity: Schema.optionalKey(Schema.Number),
})
export const TimelineSpec = Schema.Struct({
  canvas: Schema.optionalKey(
    Schema.Struct({
      ratio: Schema.optionalKey(Schema.Literals(CANVAS_RATIOS)),
      background: Schema.optionalKey(Background),
    })
  ),
  mainTrackMuted: Schema.optionalKey(Schema.Boolean),
  clips: Schema.Array(ClipSpec),
  overlays: Schema.optionalKey(Schema.Array(OverlaySpec)),
  texts: Schema.optionalKey(Schema.Array(TextSpec)),
  audio: Schema.optionalKey(Schema.Array(AudioSpec)),
  filters: Schema.optionalKey(Schema.Array(FilterSpec)),
})
export type TimelineSpec = typeof TimelineSpec.Type
export const decodeTimelineSpec = Schema.decodeUnknownResult(TimelineSpec)
