import {
  Background,
  BlendMode,
  CANVAS_RATIOS,
  CAPTION_STYLE_IDS,
  Chroma,
  ClipAnimationKind,
  Easing,
  FilterKind,
  Mask,
  TEXT_TEMPLATES,
  TextAlign,
  TextAnimationKind,
  TextStroke,
  TransitionKind,
} from '@trimo/core'
import { Schema } from 'effect'
import type { createSession } from '../bridge/session.js'
import { granularSummary, singleEditRequest } from './edit-tools.js'
import type { ToolDefinition } from './registry.js'

const Id = Schema.String
const Time = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const Revision = { ifRevision: Schema.optionalKey(Schema.Int) }
const Media = Schema.Union([
  Schema.Struct({ assetId: Id }),
  Schema.Struct({ upload: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)) }),
  Schema.Struct({ sticker: Id }),
  Schema.Struct({ path: Schema.String }),
])
const Transform = Schema.Struct({
  x: Schema.optionalKey(Schema.Number),
  y: Schema.optionalKey(Schema.Number),
  scale: Schema.optionalKey(Schema.Number),
  rotation: Schema.optionalKey(Schema.Number),
  opacity: Schema.optionalKey(Schema.Number),
})
const Placement = Schema.Struct({
  x: Schema.optionalKey(Schema.Number),
  y: Schema.optionalKey(Schema.Number),
  size: Schema.optionalKey(Schema.Number),
})
const TextAnimation = Schema.Union([
  Schema.Struct({ kind: TextAnimationKind, durationUs: Time }),
])
const ClipAnimation = Schema.Union([
  Schema.Struct({ kind: ClipAnimationKind, durationUs: Time }),
  Schema.Null,
])
const Adjust = Schema.Struct({
  brightness: Schema.Number,
  contrast: Schema.Number,
  saturation: Schema.Number,
  exposure: Schema.Number,
  highlights: Schema.Number,
  shadows: Schema.Number,
  temperature: Schema.Number,
  tint: Schema.Number,
  sharpen: Schema.Number,
  fade: Schema.Number,
  vignette: Schema.Number,
})
const textFields = {
  template: Schema.optionalKey(
    Schema.Literals(TEXT_TEMPLATES.map((template) => template.id))
  ),
  x: Schema.optionalKey(Schema.Number),
  y: Schema.optionalKey(Schema.Number),
  size: Schema.optionalKey(Schema.Number),
  color: Schema.optionalKey(Schema.String),
  background: Schema.optionalKey(Schema.Boolean),
  font: Schema.optionalKey(Schema.String),
  align: Schema.optionalKey(TextAlign),
  stroke: Schema.optionalKey(TextStroke),
  shadow: Schema.optionalKey(Schema.Boolean),
  rotation: Schema.optionalKey(Schema.Number),
  animIn: Schema.optionalKey(TextAnimation),
  animOut: Schema.optionalKey(TextAnimation),
}

const tools = [
  {
    name: 'set_clip_animation',
    description: 'Set or clear a clip entrance or exit animation.',
    input: Schema.Struct({
      clipId: Id,
      phase: Schema.Literals(['in', 'out']),
      animation: ClipAnimation,
      ...Revision,
    }),
  },
  {
    name: 'set_transition',
    description: 'Set or clear a transition on a clip or all clips.',
    input: Schema.Struct({
      clipId: Schema.Union([Id, Schema.Literal('*')]),
      transition: Schema.Union([
        Schema.Struct({
          kind: TransitionKind,
          durationUs: Schema.optionalKey(Time),
        }),
        Schema.Null,
      ]),
      ...Revision,
    }),
  },
  {
    name: 'set_stabilization',
    description: 'Set or clear clip stabilization.',
    input: Schema.Struct({
      clipId: Id,
      level: Schema.Union([
        Schema.Literals(['low', 'medium', 'high']),
        Schema.Null,
      ]),
      ...Revision,
    }),
  },
  {
    name: 'clip_to_overlay',
    description: 'Move a main-track clip to an overlay track.',
    input: Schema.Struct({
      clipId: Id,
      overlayId: Schema.optionalKey(Id),
      ...Revision,
    }),
  },
  {
    name: 'extract_audio',
    description: 'Extract a clip’s audio to an audio track.',
    input: Schema.Struct({
      clipId: Id,
      audioId: Schema.optionalKey(Id),
      ...Revision,
    }),
  },
  {
    name: 'replace_media',
    description: 'Replace the source media of a clip or overlay.',
    input: Schema.Struct({
      target: Schema.Struct({
        kind: Schema.Literals(['clip', 'overlay']),
        id: Id,
      }),
      media: Media,
      ...Revision,
    }),
  },
  {
    name: 'add_text',
    description:
      'Add a text overlay with optional template, placement and animation.',
    input: Schema.Struct({
      text: Schema.String,
      startUs: Time,
      id: Schema.optionalKey(Id),
      endUs: Schema.optionalKey(Time),
      ...textFields,
      ...Revision,
    }),
  },
  {
    name: 'update_text',
    description:
      'Update a text overlay’s content, timing, style, placement or animation.',
    input: Schema.Struct({
      textId: Id,
      text: Schema.optionalKey(Schema.String),
      startUs: Schema.optionalKey(Time),
      endUs: Schema.optionalKey(Time),
      atUs: Schema.optionalKey(Time),
      ...textFields,
      ...Revision,
    }),
  },
  {
    name: 'style_text_range',
    description: 'Style a character range within a text overlay.',
    input: Schema.Struct({
      textId: Id,
      start: Schema.Int,
      end: Schema.Int,
      font: Schema.optionalKey(Schema.String),
      color: Schema.optionalKey(Schema.String),
      sizeScale: Schema.optionalKey(Schema.Number),
      ...Revision,
    }),
  },
  {
    name: 'duplicate_text',
    description: 'Duplicate a text overlay.',
    input: Schema.Struct({
      textId: Id,
      newTextId: Schema.optionalKey(Id),
      ...Revision,
    }),
  },
  {
    name: 'set_captions',
    description: 'Add, remove or restyle caption cues.',
    input: Schema.Struct({
      remove: Schema.optionalKey(Schema.Boolean),
      cues: Schema.optionalKey(
        Schema.Array(
          Schema.Struct({ text: Schema.String, startUs: Time, endUs: Time })
        )
      ),
      style: Schema.optionalKey(Schema.Literals(CAPTION_STYLE_IDS)),
      ...Revision,
    }),
  },
  {
    name: 'add_filter_segment',
    description: 'Add a filter segment to the timeline.',
    input: Schema.Struct({
      kind: FilterKind,
      startUs: Time,
      id: Schema.optionalKey(Id),
      endUs: Schema.optionalKey(Time),
      intensity: Schema.optionalKey(Schema.Number),
      ...Revision,
    }),
  },
  {
    name: 'update_filter_segment',
    description: 'Update a filter segment’s kind, timing or intensity.',
    input: Schema.Struct({
      filterId: Id,
      kind: Schema.optionalKey(FilterKind),
      intensity: Schema.optionalKey(Schema.Number),
      startUs: Schema.optionalKey(Time),
      endUs: Schema.optionalKey(Time),
      ...Revision,
    }),
  },
  {
    name: 'set_keyframe',
    description: 'Add or update a transform or placement keyframe.',
    input: Schema.Struct({
      target: Schema.Struct({
        kind: Schema.Literals(['clip', 'overlay', 'text']),
        id: Id,
      }),
      atUs: Time,
      transform: Schema.optionalKey(Transform),
      placement: Schema.optionalKey(Placement),
      easing: Schema.optionalKey(Easing),
      ...Revision,
    }),
  },
  {
    name: 'remove_keyframe',
    description: 'Remove a transform or placement keyframe.',
    input: Schema.Struct({
      target: Schema.Struct({
        kind: Schema.Literals(['clip', 'overlay', 'text']),
        id: Id,
      }),
      atUs: Time,
      ...Revision,
    }),
  },
  {
    name: 'add_audio',
    description: 'Add an audio asset to an audio track.',
    input: Schema.Struct({
      media: Media,
      startUs: Time,
      id: Schema.optionalKey(Id),
      track: Schema.optionalKey(
        Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 2 }))
      ),
      inUs: Schema.optionalKey(Time),
      outUs: Schema.optionalKey(Time),
      volume: Schema.optionalKey(Schema.Number),
      fadeInUs: Schema.optionalKey(Time),
      fadeOutUs: Schema.optionalKey(Time),
      ...Revision,
    }),
  },
  {
    name: 'update_audio',
    description:
      'Update an audio clip’s source range, position, track and volume.',
    input: Schema.Struct({
      audioId: Id,
      startUs: Schema.optionalKey(Time),
      track: Schema.optionalKey(
        Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 2 }))
      ),
      inUs: Schema.optionalKey(Time),
      outUs: Schema.optionalKey(Time),
      volume: Schema.optionalKey(Schema.Number),
      fadeInUs: Schema.optionalKey(Time),
      fadeOutUs: Schema.optionalKey(Time),
      ...Revision,
    }),
  },
  {
    name: 'split_audio',
    description: 'Split an audio clip at a time.',
    input: Schema.Struct({
      audioId: Id,
      atUs: Time,
      newAudioId: Schema.optionalKey(Id),
      ...Revision,
    }),
  },
  {
    name: 'set_track_muted',
    description: 'Mute or unmute the main or an audio track.',
    input: Schema.Struct({
      track: Schema.Union([Schema.Literal('main'), Schema.Literals([0, 1, 2])]),
      muted: Schema.Boolean,
      ...Revision,
    }),
  },
  {
    name: 'add_overlay',
    description: 'Add media as an overlay above the main timeline.',
    input: Schema.Struct({
      media: Media,
      startUs: Time,
      id: Schema.optionalKey(Id),
      inUs: Schema.optionalKey(Time),
      outUs: Schema.optionalKey(Time),
      transform: Schema.optionalKey(Transform),
      volume: Schema.optionalKey(Schema.Number),
      blend: Schema.optionalKey(BlendMode),
      chroma: Schema.optionalKey(Chroma),
      mask: Schema.optionalKey(Mask),
      resetAdjust: Schema.optionalKey(Schema.Boolean),
      adjust: Schema.optionalKey(Adjust),
      atUs: Schema.optionalKey(Time),
      ...Revision,
    }),
  },
  {
    name: 'update_overlay',
    description: 'Update overlay timing, transform, look, volume or order.',
    input: Schema.Struct({
      overlayId: Id,
      startUs: Schema.optionalKey(Time),
      inUs: Schema.optionalKey(Time),
      outUs: Schema.optionalKey(Time),
      atUs: Schema.optionalKey(Time),
      transform: Schema.optionalKey(Transform),
      volume: Schema.optionalKey(Schema.Number),
      blend: Schema.optionalKey(BlendMode),
      chroma: Schema.optionalKey(Chroma),
      mask: Schema.optionalKey(Mask),
      resetAdjust: Schema.optionalKey(Schema.Boolean),
      adjust: Schema.optionalKey(Adjust),
      order: Schema.optionalKey(Schema.Int),
      ...Revision,
    }),
  },
  {
    name: 'set_canvas',
    description: 'Set the canvas aspect ratio and background.',
    input: Schema.Struct({
      ratio: Schema.optionalKey(Schema.Literals(CANVAS_RATIOS)),
      background: Schema.optionalKey(Background),
      ...Revision,
    }),
  },
  {
    name: 'set_markers',
    description: 'Clear and add timeline beat markers.',
    input: Schema.Struct({
      clear: Schema.optionalKey(Schema.Boolean),
      add: Schema.optionalKey(Schema.Array(Time)),
      ...Revision,
    }),
  },
] as const

export const createRemainingEditTools = (
  session: ReturnType<typeof createSession>
): ToolDefinition[] =>
  tools.map((tool) => ({
    name: tool.name,
    title: tool.name.replaceAll('_', ' '),
    description: tool.description,
    input: tool.input,
    run: (input: unknown, context: Parameters<ToolDefinition['run']>[1]) => {
      return session
        .call('edit.apply', singleEditRequest(tool.name, input), context)
        .then(granularSummary)
    },
  }))
