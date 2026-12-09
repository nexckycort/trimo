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
import { singleEditRequest } from './edit-tools.js'
import type { ToolDefinition } from './registry.js'

const Id = Schema.String
const Time = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const Revision = { ifRevision: Schema.optional(Schema.Int) }
const Media = Schema.Union([
  Schema.Struct({ assetId: Id }),
  Schema.Struct({ upload: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)) }),
  Schema.Struct({ sticker: Id }),
  Schema.Struct({ path: Schema.String }),
])
const Transform = Schema.Struct({
  x: Schema.optional(Schema.Number),
  y: Schema.optional(Schema.Number),
  scale: Schema.optional(Schema.Number),
  rotation: Schema.optional(Schema.Number),
  opacity: Schema.optional(Schema.Number),
})
const Placement = Schema.Struct({
  x: Schema.optional(Schema.Number),
  y: Schema.optional(Schema.Number),
  size: Schema.optional(Schema.Number),
})
const TextAnimation = Schema.Union([
  Schema.Struct({ kind: TextAnimationKind, durationUs: Schema.optional(Time) }),
  Schema.Null,
])
const ClipAnimation = Schema.Union([
  Schema.Struct({ kind: ClipAnimationKind, durationUs: Schema.optional(Time) }),
  Schema.Null,
])
const Adjust = Schema.Record(Schema.String, Schema.Number)
const textFields = {
  template: Schema.optional(
    Schema.Literals(TEXT_TEMPLATES.map((template) => template.id))
  ),
  x: Schema.optional(Schema.Number),
  y: Schema.optional(Schema.Number),
  size: Schema.optional(Schema.Number),
  color: Schema.optional(Schema.String),
  background: Schema.optional(Schema.Boolean),
  font: Schema.optional(Schema.String),
  align: Schema.optional(TextAlign),
  stroke: Schema.optional(TextStroke),
  shadow: Schema.optional(Schema.Boolean),
  rotation: Schema.optional(Schema.Number),
  animIn: Schema.optional(TextAnimation),
  animOut: Schema.optional(TextAnimation),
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
          durationUs: Schema.optional(Time),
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
      overlayId: Schema.optional(Id),
      ...Revision,
    }),
  },
  {
    name: 'extract_audio',
    description: 'Extract a clip’s audio to an audio track.',
    input: Schema.Struct({
      clipId: Id,
      audioId: Schema.optional(Id),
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
      id: Schema.optional(Id),
      endUs: Schema.optional(Time),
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
      text: Schema.optional(Schema.String),
      startUs: Schema.optional(Time),
      endUs: Schema.optional(Time),
      atUs: Schema.optional(Time),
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
      font: Schema.optional(Schema.String),
      color: Schema.optional(Schema.String),
      sizeScale: Schema.optional(Schema.Number),
      ...Revision,
    }),
  },
  {
    name: 'duplicate_text',
    description: 'Duplicate a text overlay.',
    input: Schema.Struct({
      textId: Id,
      newTextId: Schema.optional(Id),
      ...Revision,
    }),
  },
  {
    name: 'set_captions',
    description: 'Add, remove or restyle caption cues.',
    input: Schema.Struct({
      remove: Schema.optional(Schema.Boolean),
      cues: Schema.optional(
        Schema.Array(
          Schema.Struct({ text: Schema.String, startUs: Time, endUs: Time })
        )
      ),
      style: Schema.optional(Schema.Literals(CAPTION_STYLE_IDS)),
      ...Revision,
    }),
  },
  {
    name: 'add_filter_segment',
    description: 'Add a filter segment to the timeline.',
    input: Schema.Struct({
      kind: FilterKind,
      startUs: Time,
      id: Schema.optional(Id),
      endUs: Schema.optional(Time),
      intensity: Schema.optional(Schema.Number),
      ...Revision,
    }),
  },
  {
    name: 'update_filter_segment',
    description: 'Update a filter segment’s kind, timing or intensity.',
    input: Schema.Struct({
      filterId: Id,
      kind: Schema.optional(FilterKind),
      intensity: Schema.optional(Schema.Number),
      startUs: Schema.optional(Time),
      endUs: Schema.optional(Time),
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
      transform: Schema.optional(Transform),
      placement: Schema.optional(Placement),
      easing: Schema.optional(Easing),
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
      id: Schema.optional(Id),
      track: Schema.optional(
        Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 2 }))
      ),
      inUs: Schema.optional(Time),
      outUs: Schema.optional(Time),
      volume: Schema.optional(Schema.Number),
      fadeInUs: Schema.optional(Time),
      fadeOutUs: Schema.optional(Time),
      ...Revision,
    }),
  },
  {
    name: 'update_audio',
    description:
      'Update an audio clip’s source range, position, track and volume.',
    input: Schema.Struct({
      audioId: Id,
      startUs: Schema.optional(Time),
      track: Schema.optional(
        Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 2 }))
      ),
      inUs: Schema.optional(Time),
      outUs: Schema.optional(Time),
      volume: Schema.optional(Schema.Number),
      fadeInUs: Schema.optional(Time),
      fadeOutUs: Schema.optional(Time),
      ...Revision,
    }),
  },
  {
    name: 'split_audio',
    description: 'Split an audio clip at a time.',
    input: Schema.Struct({
      audioId: Id,
      atUs: Time,
      newAudioId: Schema.optional(Id),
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
      id: Schema.optional(Id),
      inUs: Schema.optional(Time),
      outUs: Schema.optional(Time),
      transform: Schema.optional(Transform),
      volume: Schema.optional(Schema.Number),
      blend: Schema.optional(BlendMode),
      chroma: Schema.optional(Chroma),
      mask: Schema.optional(Mask),
      adjust: Schema.optional(Adjust),
      ...Revision,
    }),
  },
  {
    name: 'update_overlay',
    description: 'Update overlay timing, transform, look, volume or order.',
    input: Schema.Struct({
      overlayId: Id,
      startUs: Schema.optional(Time),
      inUs: Schema.optional(Time),
      outUs: Schema.optional(Time),
      atUs: Schema.optional(Time),
      transform: Schema.optional(Transform),
      volume: Schema.optional(Schema.Number),
      blend: Schema.optional(BlendMode),
      chroma: Schema.optional(Chroma),
      mask: Schema.optional(Mask),
      resetAdjust: Schema.optional(Schema.Boolean),
      adjust: Schema.optional(Adjust),
      order: Schema.optional(Schema.Int),
      ...Revision,
    }),
  },
  {
    name: 'set_canvas',
    description: 'Set the canvas aspect ratio and background.',
    input: Schema.Struct({
      ratio: Schema.optional(Schema.Literals(CANVAS_RATIOS)),
      background: Schema.optional(Background),
      ...Revision,
    }),
  },
  {
    name: 'set_markers',
    description: 'Clear and add timeline beat markers.',
    input: Schema.Struct({
      clear: Schema.optional(Schema.Boolean),
      add: Schema.optional(Schema.Array(Time)),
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
      return session.call(
        'edit.apply',
        singleEditRequest(tool.name, input),
        context
      )
    },
  }))
