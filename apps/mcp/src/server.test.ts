import { afterEach, describe, expect, it } from 'bun:test'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { EditOp, PublicMediaRef } from '@trimo/agent'
import { Schema } from 'effect'
import { startBridgeHost } from './bridge/host.js'
import { createSession } from './bridge/session.js'
import { packageVersion } from './package-version.js'
import { addSourcePaths, createMcpServer } from './server.js'
import { withReadableTimeSchema } from './tools/readable-time.js'

const servers: { close: () => Promise<void> }[] = []
const bridges: ReturnType<typeof startBridgeHost>[] = []
const clients: Client[] = []

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()))
  await Promise.all(servers.splice(0).map((server) => server.close()))
  await Promise.all(bridges.splice(0).map((bridge) => bridge.close()))
})

const setup = async (open = true, launch?: (url: string) => void) => {
  const bridge = startBridgeHost({ editorUrl: 'https://trimo-editor.evuo.cc' })
  bridges.push(bridge)
  const session = createSession(async () => bridge.pairingUrl(), 10)
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()
  const server = await createMcpServer(
    session,
    bridge,
    serverTransport,
    open,
    launch
  )
  servers.push(server)
  const client = new Client({ name: 'test-client', version: '1.0.0' })
  clients.push(client)
  await client.connect(clientTransport)
  return client
}

describe('stdio MCP protocol', () => {
  it('adds imported source paths to later state results', () => {
    const sourcePaths = new Map<string, string>()
    addSourcePaths(
      'import_media',
      { assets: [{ assetId: 'asset-a', path: '/tmp/a.mp4' }] },
      sourcePaths
    )
    expect(
      addSourcePaths(
        'get_state',
        { project: { assets: [{ id: 'asset-a' }, { id: 'asset-b' }] } },
        sourcePaths
      )
    ).toEqual({
      project: {
        assets: [
          { id: 'asset-a', sourcePath: '/tmp/a.mp4' },
          { id: 'asset-b' },
        ],
      },
    })
  })

  it.each([false, true])(
    'respects the server open=%s setting for connect',
    async (open) => {
      const launches: string[] = []
      const client = await setup(open, (url) => {
        launches.push(url)
      })
      const result = await client.callTool({
        name: 'connect',
        arguments: { wait: false },
      })
      expect(result.isError).not.toBe(true)
      expect(result.content).toHaveLength(1)
      expect(launches).toHaveLength(open ? 1 : 0)
    }
  )

  it('reports the package manifest version in MCP metadata', async () => {
    const client = await setup()
    expect(client.getServerVersion()).toMatchObject({
      name: 'trimo-mcp',
      version: packageVersion,
    })
  })

  it('lists all 80 tools with JSON schemas', async () => {
    const client = await setup()
    const result = await client.listTools()
    expect(result.tools).toHaveLength(80)
    expect(result.tools.every((tool) => tool.annotations !== undefined)).toBe(
      true
    )
    expect(
      result.tools.find((tool) => tool.name === 'get_state')?.annotations
    ).toMatchObject({ readOnlyHint: true })
    expect(
      result.tools.find((tool) => tool.name === 'trim_clip')?.annotations
        ?.idempotentHint
    ).toBeUndefined()
    const driftedTools = EditOp.members.flatMap((operation) => {
      const { op, ...fields } = operation.fields
      const name = op.literal
      if (name === 'add_media') return []
      const document = Schema.toJsonSchemaDocument(
        Schema.Struct({ ...fields, ifRevision: Schema.optionalKey(Schema.Int) })
      )
      const expected = {
        ...document.schema,
        ...('properties' in document.schema && {
          properties: withReadableTimeSchema(document.schema.properties),
        }),
        ...(Object.keys(document.definitions).length > 0 && {
          $defs: {
            ...Object.fromEntries(
              Object.entries(document.definitions).map(([key, schema]) => [
                key,
                withReadableTimeSchema(schema),
              ])
            ),
            ...('MediaRef' in document.definitions && {
              MediaRef: Schema.toJsonSchemaDocument(PublicMediaRef).schema,
            }),
          },
        }),
      }
      const advertised = result.tools.find((tool) => tool.name === name)
      return isDeepStrictEqual(advertised?.inputSchema, expected) ? [] : [name]
    })
    expect(driftedTools).toEqual([])
    expect(result.tools.map((tool) => tool.name)).toEqual([
      'connect',
      'get_state',
      'get_capabilities',
      'get_schema',
      'list_projects',
      'create_project',
      'open_project',
      'wait_until_ready',
      'open_project_file',
      'save_project_file',
      'save_checkpoint',
      'list_checkpoints',
      'restore_checkpoint',
      'delete_checkpoint',
      'apply_edits',
      'add_clip',
      'move_clip',
      'trim_clip',
      'split_clip',
      'update_clip',
      'duplicate_clip',
      'delete_item',
      'set_clip_look',
      'set_clip_framing',
      'set_timeline',
      'import_media',
      'analyze_media',
      'set_clip_animation',
      'set_transition',
      'set_stabilization',
      'clip_to_overlay',
      'extract_audio',
      'replace_media',
      'add_text',
      'update_text',
      'style_text_range',
      'duplicate_text',
      'set_captions',
      'add_filter_segment',
      'update_filter_segment',
      'set_keyframe',
      'remove_keyframe',
      'add_audio',
      'update_audio',
      'split_audio',
      'set_track_muted',
      'add_overlay',
      'update_overlay',
      'set_canvas',
      'set_markers',
      'remove_silences',
      'snap_cuts_to_beat',
      'seek',
      'play',
      'pause',
      'undo',
      'redo',
      'export_video',
      'preview_frame',
      'reverse_clip',
      'freeze_frame',
      'add_motion_graphic',
      'add_vector_scene',
      'add_audio_visualizer',
      'import_fframes_render',
      'inspect_motion',
      'contact_sheet',
      'inspect_colors',
      'detect_black_frames',
      'inspect_keyframes',
      'inspect_layout',
      'validate_project',
      'inspect_audio',
      'detect_beats',
      'compare_revisions',
      'get_feedback',
      'add_feedback',
      'resolve_feedback',
      'preview_range',
      'render_range',
    ])
    expect(
      result.tools.find((tool) => tool.name === 'apply_edits')?.inputSchema
    ).toMatchObject({
      type: 'object',
      properties: { edits: { type: 'array' } },
    })
    expect(
      result.tools.every((tool) => tool.outputSchema?.type === 'object')
    ).toBe(true)
    expect(
      result.tools.find((tool) => tool.name === 'import_media')?.inputSchema
    ).toMatchObject({
      type: 'object',
      properties: { paths: { type: 'array', minItems: 1, maxItems: 50 } },
    })
  })

  it('does not advertise rejected null values for optional fields on any tool', async () => {
    const client = await setup()
    const result = await client.listTools()
    const nullableFields = result.tools.flatMap((tool) => {
      const schema = tool.inputSchema as {
        properties?: Record<string, unknown>
        required?: string[]
      }
      return Object.entries(schema.properties ?? {})
        .filter(
          ([key, value]) =>
            !schema.required?.includes(key) && acceptsNull(value)
        )
        .map(([key]) => `${tool.name}.${key}`)
    })
    expect(nullableFields).toEqual([
      'set_clip_look.filter',
      'set_clip_look.effect',
      'set_clip_look.mask',
      'add_text.box',
      'add_text.stroke',
      'update_text.box',
      'update_text.stroke',
      'add_audio.duck',
      'update_audio.duck',
      'add_overlay.chroma',
      'add_overlay.mask',
      'update_overlay.chroma',
      'update_overlay.mask',
    ])
    const nullableLook = await client.callTool({
      name: 'set_clip_look',
      arguments: { clipId: 'clip', filter: null, effect: null },
    })
    expect(JSON.parse(textContent(nullableLook))).toMatchObject({
      error: { code: 'not_connected' },
    })
    const addText = result.tools.find((tool) => tool.name === 'add_text')
    expect(JSON.stringify(addText?.inputSchema)).toContain('"durationUs"')
    const overlay = result.tools.find((tool) => tool.name === 'add_overlay')
    const overlaySchema = JSON.stringify(overlay?.inputSchema)
    expect(overlaySchema).toContain('"brightness"')
    expect(overlaySchema).toContain('"vignette"')
    expect(overlaySchema).toContain('"resetAdjust"')
    expect(overlaySchema).toContain('"atUs"')
  })

  it('publishes concrete edit and timeline schemas', async () => {
    const client = await setup()
    const tools = await client.listTools()
    for (const name of [
      'apply_edits',
      'set_timeline',
      'add_clip',
      'add_audio',
      'add_overlay',
      'replace_media',
    ]) {
      const schema = JSON.stringify(
        tools.tools.find((tool) => tool.name === name)?.inputSchema
      )
      expect(schema).toContain('"path"')
      expect(schema).toContain('"assetId"')
      expect(schema).not.toContain('"upload"')
    }
    const applyEdits = tools.tools.find((tool) => tool.name === 'apply_edits')
    const setTimeline = tools.tools.find((tool) => tool.name === 'set_timeline')
    const applySchema = JSON.stringify(applyEdits?.inputSchema)
    const timelineSchema = JSON.stringify(setTimeline?.inputSchema)
    expect(applySchema).toContain('"enum":["add_clip"]')
    expect(applySchema).toContain('"id":{"type":"string"}')
    expect(applySchema).toContain('"assetId":{"type":"string"}')
    expect(applySchema).toContain('"path":{"type":"string"}')
    expect(timelineSchema).toContain('"media"')
    expect(timelineSchema).toContain('"transition"')
  })

  it('describes every edit operation and preset catalog without an editor connection', async () => {
    const client = await setup()
    const result = await client.callTool({ name: 'get_schema', arguments: {} })
    const catalog = JSON.parse(textContent(result))
    expect(catalog).toMatchObject({
      filters: expect.arrayContaining(['vivid']),
      effects: expect.any(Array),
      transitions: expect.arrayContaining(['wipe']),
      textStyles: expect.any(Array),
      captionStyles: expect.any(Array),
    })
    expect(
      catalog.editOperation.anyOf.map(
        (op: { properties: { op: { enum: string[] } } }) =>
          op.properties.op.enum[0]
      )
    ).toEqual(EditOp.members.map((op) => op.fields.op.literal))
    const selected = await client.callTool({
      name: 'get_schema',
      arguments: { op: 'split_clip' },
    })
    expect(JSON.parse(textContent(selected))).toMatchObject({
      editOperation: {
        properties: {
          op: { enum: ['split_clip'] },
          atUs: { anyOf: [{ type: 'integer' }, { type: 'string' }] },
        },
      },
    })
  })

  it('lists the audio cleanup options on the clip and audio edits', async () => {
    const client = await setup()
    const fields = async (op: string) =>
      Object.keys(
        JSON.parse(
          textContent(
            await client.callTool({ name: 'get_schema', arguments: { op } })
          )
        ).editOperation.properties
      )
    expect(await fields('update_clip')).toEqual(
      expect.arrayContaining(['noiseReduction', 'enhanceVoice'])
    )
    expect(await fields('update_audio')).toEqual(
      expect.arrayContaining([
        'noiseReduction',
        'enhanceVoice',
        'voice',
        'duck',
      ])
    )
  })

  it('matches optional and nullable field schemas to decoding', async () => {
    const client = await setup()
    const batch = await client.callTool({
      name: 'apply_edits',
      arguments: {
        edits: [{ op: 'add_clip', media: { assetId: 'a' }, id: null }],
      },
    })
    expect(JSON.parse(textContent(batch))).toMatchObject({
      error: { code: 'bad_request' },
    })
    const timeline = await client.callTool({
      name: 'set_timeline',
      arguments: {
        timeline: {
          clips: [{ media: { assetId: 'a' }, id: null }],
        },
      },
    })
    expect(JSON.parse(textContent(timeline))).toMatchObject({
      error: { code: 'bad_request' },
    })
    const nullable = await client.callTool({
      name: 'set_clip_look',
      arguments: { clipId: '*', filter: null },
    })
    expect(JSON.parse(textContent(nullable))).toMatchObject({
      error: { code: 'not_connected' },
    })
  })

  it('accepts null to clear overlay effects and text strokes', async () => {
    const client = await setup()
    const overlay = await client.callTool({
      name: 'update_overlay',
      arguments: { overlayId: 'overlay', chroma: null, mask: null },
    })
    const text = await client.callTool({
      name: 'update_text',
      arguments: { textId: 'text', stroke: null },
    })
    for (const result of [overlay, text]) {
      expect(JSON.parse(textContent(result))).toMatchObject({
        error: { code: 'not_connected' },
      })
    }
  })

  it('rejects null optional values and incomplete text animations', async () => {
    const client = await setup()
    const nullSteps = await client.callTool({
      name: 'undo',
      arguments: { steps: null },
    })
    expect(JSON.parse(textContent(nullSteps))).toMatchObject({
      error: { code: 'bad_request' },
    })
    const missingDuration = await client.callTool({
      name: 'add_text',
      arguments: {
        text: 'Title',
        startUs: 0,
        animIn: { kind: 'fade' },
      },
    })
    expect(JSON.parse(textContent(missingDuration))).toMatchObject({
      error: { code: 'bad_request' },
    })
  })

  it('maps invalid arguments and missing editor errors to tool errors', async () => {
    const client = await setup()
    const invalid = await client.callTool({
      name: 'get_state',
      arguments: { detail: 'invalid' },
    })
    expect(invalid).toMatchObject({ isError: true })
    expect(JSON.parse(textContent(invalid))).toMatchObject({
      error: { code: 'bad_request' },
    })
    const disconnected = await client.callTool({
      name: 'get_state',
      arguments: {},
    })
    expect(disconnected).toMatchObject({ isError: true })
    expect(JSON.parse(textContent(disconnected))).toMatchObject({
      error: { code: 'not_connected' },
    })
  })

  it('returns pairing details from connect without waiting', async () => {
    const client = await setup()
    const result = await client.callTool({
      name: 'connect',
      arguments: { open: false, wait: false },
    })
    expect(result).toMatchObject({ structuredContent: { connected: false } })
    expect(JSON.parse(textContent(result))).toMatchObject({
      connected: false,
      url: expect.stringContaining('#agent='),
      pairingCode: expect.stringMatching(/^\d{4,5}\.[A-Za-z0-9_-]{43}$/),
    })
  })

  it('opens a file over MCP and reports editor-only tools in headless mode', async () => {
    const client = await setup(false)
    const path = fileURLToPath(
      new URL('../fixtures/projects/current.json', import.meta.url)
    )
    expect(
      await client.callTool({
        name: 'open_project_file',
        arguments: { path },
      })
    ).toMatchObject({
      structuredContent: {
        format: 'json',
        project: { name: 'Headless fixture' },
      },
    })
    expect(await client.callTool({ name: 'get_state' })).toMatchObject({
      structuredContent: {
        mode: 'headless',
        project: { durationUs: 3_000_000 },
      },
    })
    const preview = await client.callTool({ name: 'preview_frame' })
    expect(preview.isError).toBe(true)
    expect(JSON.parse(textContent(preview))).toMatchObject({
      error: {
        code: 'requires_editor',
        hint: expect.stringContaining('connect'),
      },
    })
  })
})

const textContent = (result: Record<string, unknown>) => {
  const first =
    'content' in result && Array.isArray(result.content)
      ? result.content[0]
      : undefined
  return typeof first === 'object' &&
    first !== null &&
    'text' in first &&
    typeof first.text === 'string'
    ? first.text
    : ''
}

const acceptsNull = (schema: unknown): boolean => {
  if (typeof schema !== 'object' || schema === null) return false
  const type = 'type' in schema ? schema.type : undefined
  if (type === 'null' || (Array.isArray(type) && type.includes('null')))
    return true
  const anyOf =
    'anyOf' in schema && Array.isArray(schema.anyOf) ? schema.anyOf : []
  const oneOf =
    'oneOf' in schema && Array.isArray(schema.oneOf) ? schema.oneOf : []
  return [...anyOf, ...oneOf].some(acceptsNull)
}
