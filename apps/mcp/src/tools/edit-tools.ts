import {
  compileTimeline,
  EDITOR_FEATURES,
  EditOp,
  TimelineSpec,
  AgentError,
} from '@trimo/agent'
import { Project } from '@trimo/core'
import { Schema } from 'effect'
import type { createSession } from '../bridge/session.js'
import { nextUploadStream, prepareMediaRequest } from './media-tools.js'
import type { ToolContext, ToolDefinition } from './registry.js'

const BatchOptions = {
  ifRevision: Schema.optionalKey(Schema.Int),
  dryRun: Schema.optionalKey(Schema.Boolean),
  wait: Schema.optionalKey(Schema.Literals(['none', 'media', 'proxies'])),
  returnState: Schema.optionalKey(Schema.Boolean),
}

export type EditSession = ReturnType<typeof createSession> & {
  readonly headless?: boolean
}

const TimelineInput = Schema.Struct({
  timeline: TimelineSpec,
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
    description:
      'Update clip range, speed, volume, fades, noiseReduction (0 to 1) and enhanceVoice.',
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
    description:
      'Set a clip filter, effect, adjustment values and mask. A mask shows the project background around its shape: x and y are its center from 0 to 1 in the visible frame, width and height scale the shape, rotation is clockwise degrees and feather goes from 0 to 1. "linear" keeps the side above its edge and "mirror" keeps a band. null removes it.',
  },
  {
    name: 'set_clip_framing',
    description: 'Set a clip crop, transform, flip or fit mode.',
  },
] as const

export const createEditTools = (session: EditSession): ToolDefinition[] => [
  {
    name: 'apply_edits',
    title: 'Apply edits',
    description:
      'Apply one batch as a single undo step, or validate it with dryRun.',
    input: Schema.Struct({
      edits: Schema.Array(EditOp).check(
        Schema.isMinLength(1),
        Schema.isMaxLength(500)
      ),
      ...BatchOptions,
      strict: Schema.optionalKey(Schema.Boolean),
    }),
    run: (input, context) =>
      applyMediaEdit(session, batchRequest(input), context),
  },
  ...granular.map((tool) => createGranularEditTool(session, tool)),
  {
    name: 'set_timeline',
    title: 'Set timeline',
    description:
      'Replace the provided timeline lanes in one undoable operation, or validate with dryRun.',
    input: TimelineInput,
    run: async (input, context) => {
      const settings = Schema.decodeUnknownSync(TimelineInput)(input)
      const { timeline, ...options } = settings
      const normalized = normalizeTimelinePaths(timeline)
      await readyToEdit(session, options.dryRun)
      const state = await session.call('state.get', { detail: 'full' })
      const decoded = Schema.decodeUnknownResult(
        Schema.Struct({
          projectFile: Schema.optionalKey(Project),
          revision: Schema.optionalKey(Schema.Int),
        })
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
      return applyMediaEdit(
        session,
        {
          ops: compileTimeline(
            decoded.success.projectFile,
            normalized.timeline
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
          ifRevision: options.ifRevision ?? decoded.success.revision,
        },
        context
      )
    },
  },
]

export const normalizeTimelinePaths = (input: typeof TimelineSpec.Type) => {
  const paths = new Map<string, string>()
  let index = 0
  const normalizeItem = <
    T extends {
      media?:
        | { assetId: string }
        | { upload: number }
        | { sticker: string }
        | { path: string }
    },
  >(
    item: T
  ) => {
    if (!item.media || !('path' in item.media)) return item
    const id = `mcp-path-${++index}-${crypto.randomUUID()}`
    paths.set(id, item.media.path)
    return { ...item, media: { assetId: id } }
  }
  return {
    timeline: {
      ...input,
      clips: input.clips.map(normalizeItem),
      ...(input.overlays && { overlays: input.overlays.map(normalizeItem) }),
      ...(input.audio && { audio: input.audio.map(normalizeItem) }),
    },
    paths,
  }
}

export const createGranularEditTool = (
  session: EditSession,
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
      return granularSummary(await applyMediaEdit(session, request, context))
    },
  }
}

const applyMediaEdit = async (
  session: EditSession,
  request: Readonly<Record<string, unknown>>,
  context: ToolContext
) => {
  if (session.headless) return session.call('edit.apply', request, context)
  const features = await readyToEdit(session, request.dryRun)
  const prepared = await prepareMediaRequest(request, nextUploadStream)
  try {
    return await session.call('edit.apply', prepared.params, {
      ...context,
      uploads: prepared.uploads,
      features,
    })
  } finally {
    prepared.uploads.forEach((upload) => upload.source.destroy?.())
  }
}

const readyToEdit = async (session: EditSession, dryRun: unknown) => {
  const features = dryRun === true ? [EDITOR_FEATURES.dryRun] : []
  if (!session.headless) await session.ready('edit.apply', features)
  return features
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
