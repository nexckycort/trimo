import { AgentError } from '@trimo/agent'
import { Schema } from 'effect'
import type { startBridgeHost } from '../bridge/host.js'
import type { createSession } from '../bridge/session.js'
import { requiresEditor } from '../headless/session.js'
import { openBrowser } from '../open-browser.js'
import type { ToolDefinition } from './registry.js'
import { getSchema, SchemaInput } from './schema.js'

const Empty = Schema.Struct({})
const ConnectInput = Schema.Struct({
  open: Schema.optionalKey(Schema.Boolean),
  wait: Schema.optionalKey(Schema.Boolean),
  timeoutMs: Schema.optionalKey(
    Schema.Int.check(
      Schema.isGreaterThanOrEqualTo(0),
      Schema.isLessThanOrEqualTo(600_000)
    )
  ),
})
const StateInput = Schema.Struct({
  detail: Schema.optionalKey(Schema.Literals(['summary', 'full'])),
})
const CreateProjectInput = Schema.Struct({
  name: Schema.optionalKey(Schema.String),
})
const OpenProjectInput = Schema.Struct({ projectId: Schema.String })
const WaitInput = Schema.Struct({
  media: Schema.optionalKey(Schema.Boolean),
  stabilization: Schema.optionalKey(Schema.Boolean),
  timeoutMs: Schema.optionalKey(
    Schema.Int.check(
      Schema.isGreaterThanOrEqualTo(0),
      Schema.isLessThanOrEqualTo(600_000)
    )
  ),
})

export const createSessionTools = (
  session: ReturnType<typeof createSession>,
  bridge: ReturnType<typeof startBridgeHost> | undefined,
  open = true,
  launch = openBrowser
): ToolDefinition[] => [
  {
    name: 'connect',
    title: 'Connect to Trimo',
    description:
      'Open the pairing URL and wait for the Trimo editor to connect.',
    input: ConnectInput,
    run: async (input) => {
      if (!bridge) throw requiresEditor('connect')
      const options = Schema.decodeUnknownSync(ConnectInput)(input)
      const url = await bridge.pairingUrl()
      const pairingCode = url.split('#agent=')[1] ?? ''
      if (open && options.open !== false && !session.controller) launch(url)
      if (options.wait === false)
        return {
          connected: Boolean(session.controller),
          url,
          pairingCode,
          ...(session.app && { app: session.app }),
          ...(session.access && { access: { read: true, ...session.access } }),
        }
      const controller = await bridge.waitForController(
        options.timeoutMs ?? 60_000
      )
      if (!controller)
        throw new AgentError(
          'not_connected',
          'No editor is connected',
          `Open ${url} and call connect`
        )
      return {
        connected: true,
        url,
        pairingCode,
        ...(session.app && { app: session.app }),
        ...(session.access && { access: { read: true, ...session.access } }),
      }
    },
  },
  {
    name: 'get_state',
    title: 'Get editor state',
    description:
      'Read the current project, timeline, playhead, selection, jobs and editor status.',
    input: StateInput,
    run: (_input, context) => session.call('state.get', _input, context),
  },
  {
    name: 'get_capabilities',
    title: 'Get editor capabilities',
    description:
      'Read the connected editor’s fonts, stickers, export options, GPU and limits.',
    input: Empty,
    run: (_input, context) => session.call('capabilities.get', {}, context),
  },
  {
    name: 'get_schema',
    title: 'Get edit schema',
    description:
      'List edit operation parameters and supported filters, effects, transitions, text templates and caption styles. Pass op for one operation. No editor connection is needed.',
    input: SchemaInput,
    annotations: { readOnlyHint: true, idempotentHint: true },
    run: async (input) =>
      getSchema(Schema.decodeUnknownSync(SchemaInput)(input).op),
  },
  {
    name: 'list_projects',
    title: 'List projects',
    description: 'List projects available in the connected editor.',
    input: Empty,
    run: (_input, context) => session.call('projects.list', {}, context),
  },
  {
    name: 'create_project',
    title: 'Create project',
    description: 'Create and open a new project in Trimo.',
    input: CreateProjectInput,
    run: (_input, context) => session.call('projects.create', _input, context),
  },
  {
    name: 'open_project',
    title: 'Open project',
    description: 'Open an existing Trimo project by id.',
    input: OpenProjectInput,
    run: (_input, context) => session.call('projects.open', _input, context),
  },
  {
    name: 'wait_until_ready',
    title: 'Wait until ready',
    description:
      'Wait for imported media and optional stabilization work to finish.',
    input: WaitInput,
    run: (_input, context) => session.call('ready.wait', _input, context),
  },
]
