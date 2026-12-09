import { compileTimeline, EditOp, TimelineSpec, AgentError } from '@trimo/agent'
import { Crop, EffectKind, FilterKind, Project } from '@trimo/core'
import { Schema } from 'effect'
import type { createSession } from '../bridge/session.js'
import type { ToolDefinition } from './registry.js'

const BatchOptions = {
  ifRevision: Schema.optionalKey(Schema.Int),
  wait: Schema.optionalKey(Schema.Boolean),
  returnState: Schema.optionalKey(Schema.Boolean),
}

const Id = Schema.String
const Time = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const Revision = { ifRevision: Schema.optionalKey(Schema.Int) }
const ClipMedia = Schema.Union([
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
      id: Schema.optionalKey(Id),
      index: Schema.optionalKey(Schema.Int),
      inUs: Schema.optionalKey(Time),
      outUs: Schema.optionalKey(Time),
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
      newClipId: Schema.optionalKey(Id),
      ...Revision,
    }),
  },
  {
    name: 'update_clip',
    description: 'Update clip range, speed, volume and fades.',
    input: Schema.Struct({
      clipId: Id,
      inUs: Schema.optionalKey(Time),
      outUs: Schema.optionalKey(Time),
      speed: Schema.optionalKey(Schema.Number),
      volume: Schema.optionalKey(Schema.Number),
      fadeInUs: Schema.optionalKey(Time),
      fadeOutUs: Schema.optionalKey(Time),
      ...Revision,
    }),
  },
  {
    name: 'duplicate_clip',
    description: 'Duplicate a clip on the main timeline.',
    input: Schema.Struct({
      clipId: Id,
      newClipId: Schema.optionalKey(Id),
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
      filter: Schema.optionalKey(Schema.Union([FilterKind, Schema.Null])),
      filterIntensity: Schema.optionalKey(Schema.Number),
      resetAdjust: Schema.optionalKey(Schema.Boolean),
      adjust: Schema.optionalKey(Schema.Record(Schema.String, Schema.Number)),
      effect: Schema.optionalKey(Schema.Union([EffectKind, Schema.Null])),
      effectIntensity: Schema.optionalKey(Schema.Number),
      ...Revision,
    }),
  },
  {
    name: 'set_clip_framing',
    description: 'Set a clip crop, transform, flip or fit mode.',
    input: Schema.Struct({
      clipId: Id,
      atUs: Schema.optionalKey(Time),
      crop: Schema.optionalKey(Crop),
      flip: Schema.optionalKey(Schema.Literals(['x', 'y'])),
      rotate90: Schema.optionalKey(Schema.Boolean),
      fit: Schema.optionalKey(Schema.Literals(['fit', 'fill'])),
      transform: Schema.optionalKey(Transform),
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
      strict: Schema.optionalKey(Schema.Boolean),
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
        Schema.Struct({ projectFile: Schema.optionalKey(Project) })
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
