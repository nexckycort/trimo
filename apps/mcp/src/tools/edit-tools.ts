import { compileTimeline, EditOp, TimelineSpec, AgentError } from '@trimo/agent'
import { Project } from '@trimo/core'
import { Schema } from 'effect'
import type { createSession } from '../bridge/session.js'
import { nextUploadStream, prepareMediaRequest } from './media-tools.js'
import type { ToolDefinition } from './registry.js'

const BatchOptions = {
  ifRevision: Schema.optionalKey(Schema.Int),
  wait: Schema.optionalKey(Schema.Literals(['none', 'media', 'proxies'])),
  returnState: Schema.optionalKey(Schema.Boolean),
}

const ToolEditOp = Schema.Record(Schema.String, Schema.Unknown)
const TimelineInput = Schema.Struct({
  timeline: Schema.Record(Schema.String, Schema.Unknown),
  ...BatchOptions,
})

const granular = [
  {
    name: 'add_clip',
    description: 'Add a media clip to the main timeline.',
  },
  {
    name: 'move_clip',
    description: 'Move a clip to a new main timeline index.',
  },
  {
    name: 'trim_clip',
    description: 'Trim the start or end of a clip by a microsecond delta.',
  },
  {
    name: 'split_clip',
    description: 'Split the clip at the playhead or a supplied time.',
  },
  {
    name: 'update_clip',
    description: 'Update clip range, speed, volume and fades.',
  },
  {
    name: 'duplicate_clip',
    description: 'Duplicate a clip on the main timeline.',
  },
  {
    name: 'delete_item',
    description:
      'Delete a clip, overlay, audio item, text, filter or transition.',
  },
  {
    name: 'set_clip_look',
    description: 'Set a clip filter, effect and adjustment values.',
  },
  {
    name: 'set_clip_framing',
    description: 'Set a clip crop, transform, flip or fit mode.',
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
      edits: Schema.Array(ToolEditOp).check(
        Schema.isMinLength(1),
        Schema.isMaxLength(500)
      ),
      ...BatchOptions,
      strict: Schema.optionalKey(Schema.Boolean),
    }),
    run: async (input, context) => {
      const prepared = await prepareMediaRequest(
        batchRequest(input),
        nextUploadStream
      )
      return session.call('edit.apply', prepared.params, {
        ...context,
        uploads: prepared.uploads,
      })
    },
  },
  ...granular.map((tool) => createGranularEditTool(session, tool)),
  {
    name: 'set_timeline',
    title: 'Set timeline',
    description:
      'Replace the provided timeline lanes in one undoable operation.',
    input: TimelineInput,
    run: async (input, context) => {
      const settings = Schema.decodeUnknownSync(TimelineInput)(input)
      const normalized = normalizeTimelinePaths(settings.timeline)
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
      const { ...options } = settings
      const prepared = await prepareMediaRequest(
        {
          ops: compileTimeline(
            decoded.success.projectFile,
            Schema.decodeUnknownSync(TimelineSpec)(normalized.timeline)
          ).map((op) => {
            const media = 'media' in op ? op.media : undefined
            const reference = Schema.decodeUnknownResult(
              Schema.Struct({ assetId: Schema.String })
            )(media)
            const path =
              reference._tag === 'Success'
                ? normalized.paths.get(reference.success.assetId)
                : undefined
            return path ? { ...op, media: { path } } : op
          }),
          ...options,
        },
        nextUploadStream
      )
      return session.call('edit.apply', prepared.params, {
        ...context,
        uploads: prepared.uploads,
      })
    },
  },
]

export const normalizeTimelinePaths = (input: Record<string, unknown>) => {
  const paths = new Map<string, string>()
  const timeline = { ...input }
  let index = 0
  for (const lane of ['clips', 'overlays', 'audio']) {
    if (!Array.isArray(timeline[lane])) continue
    timeline[lane] = timeline[lane].map((item) => {
      const decodedItem = Schema.decodeUnknownResult(
        Schema.Record(Schema.String, Schema.Unknown)
      )(item)
      if (decodedItem._tag === 'Failure') return item
      const decodedMedia = Schema.decodeUnknownResult(
        Schema.Record(Schema.String, Schema.Unknown)
      )(decodedItem.success.media)
      if (
        decodedMedia._tag === 'Failure' ||
        typeof decodedMedia.success.path !== 'string'
      )
        return item
      const id = `mcp-path-${++index}-${crypto.randomUUID()}`
      paths.set(id, decodedMedia.success.path)
      return { ...decodedItem.success, media: { assetId: id } }
    })
  }
  return { timeline, paths }
}

export const createGranularEditTool = (
  session: ReturnType<typeof createSession>,
  tool: { name: Exclude<EditOp['op'], 'add_media'>; description: string }
): ToolDefinition => {
  const operation = EditOp.members.find(
    (member) => member.fields.op.literal === tool.name
  )
  if (!operation) throw new Error(`Missing edit operation: ${tool.name}`)
  const { op, ...fields } = operation.fields
  return {
    name: op.literal,
    title: op.literal.replaceAll('_', ' '),
    description: tool.description,
    input: Schema.Struct({ ...fields, ifRevision: BatchOptions.ifRevision }),
    run: async (input, context) => {
      const { ifRevision, ...args } = Schema.decodeUnknownSync(
        Schema.Record(Schema.String, Schema.Unknown)
      )(input)
      const request = {
        ops: [{ ...args, op: op.literal }],
        ...(typeof ifRevision === 'number' && { ifRevision }),
      }
      const prepared = await prepareMediaRequest(request, nextUploadStream)
      return granularSummary(
        await session.call('edit.apply', prepared.params, {
          ...context,
          uploads: prepared.uploads,
        })
      )
    },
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

export const batchRequest = (input: unknown) => {
  const decoded = Schema.decodeUnknownResult(
    Schema.Record(Schema.String, Schema.Unknown)
  )(input)
  if (decoded._tag === 'Failure') throw decoded.failure
  const { edits, ...options } = decoded.success
  return { ops: edits, ...options }
}
