import { compileTimeline, EditOp, TimelineSpec, AgentError } from '@trimo/agent'
import { Crop, EffectKind, FilterKind, Project } from '@trimo/core'
import { Schema } from 'effect'
import type { createSession } from '../bridge/session.js'
import type { ToolDefinition } from './registry.js'

const BatchOptions = {
  ifRevision: Schema.optional(Schema.Int),
  wait: Schema.optional(Schema.Boolean),
  returnState: Schema.optional(Schema.Boolean),
}

const Id = Schema.String
const Time = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const Revision = { ifRevision: Schema.optional(Schema.Int) }
const ClipMedia = Schema.Union([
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
const TimelineInput = Schema.Struct({
  timeline: TimelineSpec,
  ...BatchOptions,
})

const granular = [
  {
    name: 'add_clip',
    description: 'Add a media clip to the main timeline.',
    input: Schema.Struct({
      media: ClipMedia,
      id: Schema.optional(Id),
      index: Schema.optional(Schema.Int),
      inUs: Schema.optional(Time),
      outUs: Schema.optional(Time),
      ...Revision,
    }),
  },
  {
    name: 'move_clip',
    description: 'Move a clip to a new main timeline index.',
    input: Schema.Struct({
      clipId: Id,
      toIndex: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
      ...Revision,
    }),
  },
  {
    name: 'trim_clip',
    description: 'Trim the start or end of a clip by a microsecond delta.',
    input: Schema.Struct({
      clipId: Id,
      edge: Schema.Literals(['start', 'end']),
      deltaUs: Schema.Number,
      ...Revision,
    }),
  },
  {
    name: 'split_clip',
    description: 'Split the clip at the playhead or a supplied time.',
    input: Schema.Struct({
      atUs: Time,
      newClipId: Schema.optional(Id),
      ...Revision,
    }),
  },
  {
    name: 'update_clip',
    description: 'Update clip range, speed, volume and fades.',
    input: Schema.Struct({
      clipId: Id,
      inUs: Schema.optional(Time),
      outUs: Schema.optional(Time),
      speed: Schema.optional(Schema.Number),
      volume: Schema.optional(Schema.Number),
      fadeInUs: Schema.optional(Time),
      fadeOutUs: Schema.optional(Time),
      ...Revision,
    }),
  },
  {
    name: 'duplicate_clip',
    description: 'Duplicate a clip on the main timeline.',
    input: Schema.Struct({
      clipId: Id,
      newClipId: Schema.optional(Id),
      ...Revision,
    }),
  },
  {
    name: 'delete_item',
    description:
      'Delete a clip, overlay, audio item, text, filter or transition.',
    input: Schema.Struct({
      kind: Schema.Literals([
        'clip',
        'overlay',
        'audio',
        'text',
        'filter',
        'transition',
      ]),
      id: Id,
      ...Revision,
    }),
  },
  {
    name: 'set_clip_look',
    description: 'Set a clip filter, effect and adjustment values.',
    input: Schema.Struct({
      clipId: Schema.Union([Id, Schema.Literal('*')]),
      filter: Schema.optional(Schema.Union([FilterKind, Schema.Null])),
      filterIntensity: Schema.optional(Schema.Number),
      resetAdjust: Schema.optional(Schema.Boolean),
      adjust: Schema.optional(Schema.Record(Schema.String, Schema.Number)),
      effect: Schema.optional(Schema.Union([EffectKind, Schema.Null])),
      effectIntensity: Schema.optional(Schema.Number),
      ...Revision,
    }),
  },
  {
    name: 'set_clip_framing',
    description: 'Set a clip crop, transform, flip or fit mode.',
    input: Schema.Struct({
      clipId: Id,
      atUs: Schema.optional(Time),
      crop: Schema.optional(Crop),
      flip: Schema.optional(Schema.Literals(['x', 'y'])),
      rotate90: Schema.optional(Schema.Boolean),
      fit: Schema.optional(Schema.Literals(['fit', 'fill'])),
      transform: Schema.optional(Transform),
      ...Revision,
    }),
  },
] as const

export const createEditTools = (
  session: ReturnType<typeof createSession>
): ToolDefinition[] => [
  {
    name: 'apply_edits',
    title: 'Apply edits',
    description: 'Apply one batch of timeline edits as a single undo step.',
    input: Schema.Struct({
      edits: Schema.Array(EditOp).check(
        Schema.isMinLength(1),
        Schema.isMaxLength(500)
      ),
      ...BatchOptions,
      strict: Schema.optional(Schema.Boolean),
    }),
    run: (input, context) =>
      session.call('edit.apply', batchRequest(input), context),
  },
  ...granular.map((tool) => ({
    name: tool.name,
    title: tool.name.replaceAll('_', ' '),
    description: tool.description,
    input: tool.input,
    run: (input: unknown, context: Parameters<ToolDefinition['run']>[1]) =>
      session
        .call('edit.apply', singleEditRequest(tool.name, input), context)
        .then(granularSummary),
  })),
  {
    name: 'set_timeline',
    title: 'Set timeline',
    description:
      'Replace the provided timeline lanes in one undoable operation.',
    input: TimelineInput,
    run: async (input, context) => {
      const settings = Schema.decodeUnknownSync(TimelineInput)(input)
      const state = await session.call('state.get', { detail: 'full' })
      const decoded = Schema.decodeUnknownResult(
        Schema.Struct({ projectFile: Schema.optional(Project) })
      )(state)
      if (decoded._tag === 'Failure')
        throw new AgentError(
          'internal',
          'The editor returned an invalid project state'
        )
      if (!decoded.success.projectFile)
        throw new AgentError(
          'no_project',
          'Open a project before setting its timeline'
        )
      const { timeline, ...options } = settings
      return session.call(
        'edit.apply',
        {
          ops: compileTimeline(decoded.success.projectFile, timeline),
          ...options,
        },
        context
      )
    },
  },
]

export const singleEditRequest = (op: string, input: unknown) => {
  const decoded = Schema.decodeUnknownResult(
    Schema.Record(Schema.String, Schema.Unknown)
  )(input)
  if (decoded._tag === 'Failure') return Promise.reject(decoded.failure)
  const { ifRevision, ...fields } = decoded.success
  return {
    ops: [{ op, ...fields }],
    ...(typeof ifRevision === 'number' && { ifRevision }),
  }
}

export const granularSummary = (value: unknown) => {
  const decoded = Schema.decodeUnknownSync(
    Schema.Struct({
      revision: Schema.Number,
      durationUs: Schema.Number,
      created: Schema.Array(Schema.Unknown),
      unchanged: Schema.Array(Schema.Number),
    })
  )(value)
  return decoded
}

const batchRequest = (input: unknown) => {
  const decoded = Schema.decodeUnknownResult(
    Schema.Record(Schema.String, Schema.Unknown)
  )(input)
  if (decoded._tag === 'Failure') return Promise.reject(decoded.failure)
  const { edits, ...options } = decoded.success
  return { ops: edits, ...options }
}
