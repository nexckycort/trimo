import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js'
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js'
import { AgentError, PreviewFrameResult, PublicMediaRef } from '@trimo/agent'
import { Schema } from 'effect'
import type { startBridgeHost } from './bridge/host.js'
import type { createSession } from './bridge/session.js'
import { packageVersion } from './package-version.js'
import {
  toolError,
  toolImageSuccess,
  toolImagesSuccess,
  toolSuccess,
} from './result.js'
import { createAnalysisTool } from './tools/analysis-tools.js'
import { createCheckpointTools } from './tools/checkpoint-tools.js'
import { createEditTools } from './tools/edit-tools.js'
import { createIterationTools } from './tools/iteration-tools.js'
import { createMediaTools } from './tools/media-tools.js'
import { createMotionTools } from './tools/motion-tools.js'
import { createOutputTools } from './tools/output-tools.js'
import {
  normalizeTimes,
  withReadableTimeSchema,
} from './tools/readable-time.js'
import type { ToolContext, ToolDefinition } from './tools/registry.js'
import { createRemainingEditTools } from './tools/remaining-edit-tools.js'
import { createSessionTools } from './tools/session-tools.js'
import { createTransportTools } from './tools/transport-tools.js'

const instructions =
  'Call connect first. Times accept integer microseconds or expressions such as 2.5s, 48f@24, playhead and cut:1. After importing, refer to media by assetId. Use dryRun with apply_edits or set_timeline to validate a proposal, then resend its commit arguments to apply exactly that proposal. Iterate with inspect_motion, contact_sheet, inspect_audio, save_checkpoint, get_feedback and preview_range before the final export.'
const ResultSchema = Schema.Record(Schema.String, Schema.Unknown)
const imageTools = new Set(['inspect_motion', 'contact_sheet'])

export const createTools = (
  session: ReturnType<typeof createSession>,
  bridge: ReturnType<typeof startBridgeHost>,
  open = true
) => [
  ...createSessionTools(session, bridge, open),
  ...createCheckpointTools(session),
  ...createEditTools(session),
  ...createMediaTools(session),
  createAnalysisTool(session),
  ...createRemainingEditTools(session),
  ...createTransportTools(session),
  ...createOutputTools(session),
  ...createMotionTools(session),
  ...createIterationTools(session),
]

export const createMcpServer = async (
  session: ReturnType<typeof createSession>,
  bridge: ReturnType<typeof startBridgeHost>,
  transport: Transport = new StdioServerTransport(),
  open = true
) => {
  const tools = createTools(session, bridge, open)
  const dryRunTools = new Set(
    tools.filter((tool) => declaresDryRun(tool.input)).map((tool) => tool.name)
  )
  const sourcePaths = new Map<string, string>()
  const server = new Server(
    { name: 'trimo-mcp', version: packageVersion },
    { capabilities: { tools: {} }, instructions }
  )
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: tools.map((tool) => ({
      name: tool.name,
      title: tool.title,
      description: tool.description,
      annotations: tool.annotations ?? toolAnnotations[tool.name] ?? {},
      inputSchema: jsonSchema(tool.input, true),
      outputSchema: jsonSchema(tool.output ?? ResultSchema),
    })),
  }))
  server.setRequestHandler(CallToolRequestSchema, async ({ params }, extra) => {
    const tool = tools.find((entry) => entry.name === params.name)
    if (!tool)
      throw new McpError(
        ErrorCode.MethodNotFound,
        `Unknown tool: ${params.name}`
      )
    const context: ToolContext = {
      signal: extra.signal,
      ...(params['_meta']?.progressToken !== undefined && {
        onProgress: (progress, message) =>
          extra.sendNotification({
            method: 'notifications/progress',
            params: {
              progressToken: params['_meta']?.progressToken,
              progress: progress * 100,
              total: 100,
              ...(message && { message }),
            },
          }),
      }),
    }
    if (
      params.arguments?.dryRun !== undefined &&
      params.arguments.dryRun !== false &&
      !dryRunTools.has(tool.name)
    )
      return toolError(
        'bad_request',
        `${tool.name} does not support dryRun`,
        'Use dryRun with apply_edits or set_timeline'
      )
    try {
      const input = await normalizeTimes(
        params.arguments ?? {},
        session,
        extra.signal
      )
      const decoded = Schema.decodeUnknownResult(tool.input)(input)
      if (decoded._tag === 'Failure')
        return toolError(
          'bad_request',
          'Tool arguments did not match the input schema',
          String(decoded.failure)
        )
      const result = addSourcePaths(
        tool.name,
        withCommitArguments(await tool.run(decoded.success, context), input),
        sourcePaths
      )
      return tool.name === 'preview_frame'
        ? toolImageSuccess(Schema.decodeUnknownSync(PreviewFrameResult)(result))
        : imageTools.has(tool.name)
          ? toolImagesSuccess(result)
          : toolSuccess(result)
    } catch (error) {
      if (error instanceof AgentError)
        return toolError(error.code, error.message, error.hint)
      return toolError(
        'internal',
        error instanceof Error ? error.message : 'Unexpected editor error'
      )
    }
  })
  await server.connect(transport)
  return server
}

const withCommitArguments = (
  result: unknown,
  input: Readonly<Record<string, unknown>>
) => {
  const proposal = Schema.decodeUnknownResult(DryRunResult)(result)
  if (input.dryRun !== true || proposal._tag === 'Failure') return result
  return {
    ...proposal.success,
    commit: {
      ...Object.fromEntries(
        Object.entries(input).filter(([key]) => key !== 'dryRun')
      ),
      ifRevision: proposal.success.revision,
    },
  }
}

const DryRunResult = Schema.StructWithRest(
  Schema.Struct({ dryRun: Schema.Literal(true), revision: Schema.Int }),
  [Schema.Record(Schema.String, Schema.Unknown)]
)

const declaresDryRun = (schema: ToolDefinition['input']) => {
  const properties = Schema.decodeUnknownResult(
    Schema.Struct({ properties: Schema.Record(Schema.String, Schema.Unknown) })
  )(Schema.toJsonSchemaDocument(schema).schema)
  return (
    properties._tag === 'Success' && 'dryRun' in properties.success.properties
  )
}

const jsonSchema = (
  schema: NonNullable<ToolDefinition['input']>,
  readable = false
) => {
  const document = Schema.toJsonSchemaDocument(schema)
  const body =
    'type' in document.schema
      ? document.schema
      : { type: 'object', properties: {} }
  return {
    ...body,
    ...(readable &&
      'properties' in body && {
        properties: withReadableTimeSchema(body.properties),
      }),
    ...(Object.keys(document.definitions).length > 0 && {
      $defs: {
        ...Object.fromEntries(
          Object.entries(document.definitions).map(([key, value]) => [
            key,
            readable ? withReadableTimeSchema(value) : value,
          ])
        ),
        ...('MediaRef' in document.definitions && {
          MediaRef: Schema.toJsonSchemaDocument(PublicMediaRef).schema,
        }),
      },
    }),
  }
}

const toolAnnotations: Record<
  string,
  NonNullable<ToolDefinition['annotations']>
> = {
  get_state: { readOnlyHint: true, idempotentHint: true },
  get_capabilities: { readOnlyHint: true, idempotentHint: true },
  list_projects: { readOnlyHint: true, idempotentHint: true },
  connect: { idempotentHint: true, openWorldHint: true },
  disconnect: { idempotentHint: true },
  undo: { destructiveHint: true },
  redo: { destructiveHint: true },
  apply_edits: { destructiveHint: true },
  set_timeline: { destructiveHint: true },
  set_captions: { destructiveHint: true },
  open_project: { destructiveHint: true },
  export_video: { destructiveHint: true, openWorldHint: true },
  import_media: { destructiveHint: true, openWorldHint: true },
  preview_frame: { readOnlyHint: true, openWorldHint: true },
}

export const addSourcePaths = (
  name: string,
  result: unknown,
  sourcePaths: Map<string, string>
) => {
  const decoded = Schema.decodeUnknownResult(
    Schema.Record(Schema.String, Schema.Unknown)
  )(result)
  if (decoded._tag === 'Failure') return result
  const value = decoded.success
  if (name === 'import_media' && Array.isArray(value.assets))
    value.assets.forEach((asset) => {
      const item = Schema.decodeUnknownResult(
        Schema.Struct({ assetId: Schema.String, path: Schema.String })
      )(asset)
      if (item._tag === 'Success')
        sourcePaths.set(item.success.assetId, item.success.path)
    })
  if (name !== 'get_state') return result
  const project = Schema.decodeUnknownResult(
    Schema.Struct({ assets: Schema.Array(Schema.Unknown) })
  )(value.project)
  if (project._tag === 'Failure') return result
  return {
    ...value,
    project: {
      ...Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown))(
        value.project
      ),
      assets: project.success.assets.map((asset) => {
        const item = Schema.decodeUnknownResult(
          Schema.Record(Schema.String, Schema.Unknown)
        )(asset)
        if (item._tag === 'Failure' || typeof item.success.id !== 'string')
          return asset
        const sourcePath = sourcePaths.get(item.success.id)
        return sourcePath ? { ...item.success, sourcePath } : asset
      }),
    },
  }
}
