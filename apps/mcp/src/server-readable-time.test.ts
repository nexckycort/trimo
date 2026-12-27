import { afterEach, expect, it } from 'bun:test'
import { EventEmitter } from 'node:events'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { EDITOR_FEATURES } from '@trimo/agent'
import { Schema } from 'effect'
import { startBridgeHost } from './bridge/host.js'
import { createSession } from './bridge/session.js'
import { createMcpServer } from './server.js'

const cleanup: (() => Promise<void>)[] = []

afterEach(async () => {
  await Promise.all(cleanup.splice(0).map((close) => close()))
})

const Request = Schema.Struct({
  id: Schema.String,
  command: Schema.String,
  params: Schema.Unknown,
})

const state = {
  revision: 7,
  playheadUs: 1_000_000,
  project: {
    durationUs: 5_000_000,
    canvas: { fps: 30 },
    clips: [{ startUs: 0 }, { startUs: 4_000_000 }],
    markers: [],
  },
}

const connectedEditor = async (
  results: Record<string, unknown>,
  features: readonly string[] = Object.values(EDITOR_FEATURES)
) => {
  const bridge = startBridgeHost({ editorUrl: 'https://trimo-editor.evuo.cc' })
  const session = createSession(async () => bridge.pairingUrl(), 10)
  const requests: (typeof Request.Type)[] = []
  const editor = Object.assign(new EventEmitter(), {
    OPEN: 1,
    readyState: 1,
    send: (message: string | Buffer) => {
      const request = Schema.decodeUnknownSync(Request)(
        JSON.parse(String(message))
      )
      requests.push(request)
      queueMicrotask(() =>
        editor.emit(
          'message',
          Buffer.from(
            JSON.stringify({
              type: 'response',
              id: request.id,
              ok: true,
              result: results[request.command],
            })
          ),
          false
        )
      )
    },
  })
  session.attach(editor, Object.keys(results), undefined, features)
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()
  const server = await createMcpServer(session, bridge, serverTransport, false)
  const client = new Client({ name: 'test-client', version: '1.0.0' })
  await client.connect(clientTransport)
  cleanup.push(
    () => client.close(),
    () => server.close(),
    () => bridge.close()
  )
  return { client, requests }
}

it('returns the resolved edits a dry run approved for the commit', async () => {
  const editor = await connectedEditor({
    'state.get': state,
    'edit.apply': { revision: 7, dryRun: true, changed: true },
  })
  const result = await editor.client.callTool({
    name: 'apply_edits',
    arguments: {
      dryRun: true,
      edits: [{ op: 'split_clip', atUs: 'playhead' }],
    },
  })
  expect(result.structuredContent).toMatchObject({
    dryRun: true,
    commit: {
      edits: [{ op: 'split_clip', atUs: 1_000_000 }],
      ifRevision: 7,
    },
  })
  expect(result.structuredContent).not.toHaveProperty('commit.dryRun')
})

it('pins a freeze frame at a temporal reference to the revision it read', async () => {
  const editor = await connectedEditor({
    'state.get': state,
    'jobs.freeze': { revision: 8, clipId: 'still' },
  })
  await editor.client.callTool({
    name: 'freeze_frame',
    arguments: { atUs: 'cut:1' },
  })
  expect(
    editor.requests.find((request) => request.command === 'jobs.freeze')?.params
  ).toEqual({ atUs: 4_000_000, ifRevision: 7 })
})

it.each([
  ['split_clip', { atUs: 1_000_000, dryRun: true }],
  ['undo', { dryRun: true }],
  ['seek', { timeUs: 5, dryRun: true }],
  ['split_clip', { atUs: 1_000_000, dryRun: 'true' }],
])(
  'refuses dryRun on %s before sending anything to the editor',
  async (name, args) => {
    const editor = await connectedEditor({
      'state.get': state,
      'edit.apply': { revision: 8, durationUs: 1, created: [], unchanged: [] },
      'edit.undo': { revision: 6, applied: 1 },
      'transport.set': { playheadUs: 5 },
    })
    const result = await editor.client.callTool({ name, arguments: args })
    expect(result.isError).toBe(true)
    expect(JSON.stringify(result.content)).toContain('bad_request')
    expect(editor.requests).toEqual([])
  }
)

it('adds commit only when the editor confirms the dry run', async () => {
  const editor = await connectedEditor({
    'state.get': state,
    'edit.apply': { revision: 8 },
  })
  const result = await editor.client.callTool({
    name: 'apply_edits',
    arguments: { dryRun: true, edits: [{ op: 'split_clip', atUs: 1 }] },
  })
  expect(result.structuredContent).not.toHaveProperty('commit')
})

it('accepts an explicit dryRun false on a tool without dry runs', async () => {
  const editor = await connectedEditor({
    'edit.undo': { revision: 6, applied: 1 },
  })
  const result = await editor.client.callTool({
    name: 'undo',
    arguments: { dryRun: false },
  })
  expect(result.isError).toBeFalsy()
  expect(editor.requests.map((request) => request.command)).toEqual([
    'edit.undo',
  ])
})

it.each([
  [
    'freeze_frame',
    { atUs: 1_000_000, ifRevision: 7 },
    'jobs.freeze.ifRevision',
  ],
  ['preview_frame', { assetId: 'a', count: 3 }, 'frame.capture.source'],
  ['preview_frame', { socialLayout: 'reels' }, 'frame.capture.socialLayout'],
  [
    'export_video',
    { outputPath: '/tmp/trimo-old-editor.mp4', fps: 24 },
    'export.exactSettings',
  ],
  [
    'export_video',
    { outputPath: '/tmp/trimo-old-editor.mp4', resolution: 2160 },
    'export.exactSettings',
  ],
  [
    'export_video',
    { outputPath: '/tmp/trimo-old-editor.m4a', audioOnly: true },
    'export.exactSettings',
  ],
])(
  'refuses %s options an older editor would ignore before sending anything',
  async (name, args, feature) => {
    const editor = await connectedEditor(
      {
        'jobs.freeze': { revision: 8, clipId: 'still' },
        'frame.capture': {},
        'export.run': {},
      },
      ['edit.dryRun']
    )
    const result = await editor.client.callTool({ name, arguments: args })
    expect(result.isError).toBe(true)
    expect(JSON.stringify(result.content)).toContain('unsupported_by_editor')
    expect(JSON.stringify(result.content)).toContain(feature)
    expect(editor.requests).toEqual([])
  }
)

it('still freezes a frame on an older editor without a revision pin', async () => {
  const editor = await connectedEditor(
    { 'jobs.freeze': { revision: 8, clipId: 'still' } },
    ['edit.dryRun']
  )
  const result = await editor.client.callTool({
    name: 'freeze_frame',
    arguments: { atUs: 1_000_000 },
  })
  expect(result.isError).toBeFalsy()
  expect(editor.requests[0]?.params).toEqual({ atUs: 1_000_000 })
})

it.each(['save_checkpoint', 'restore_checkpoint', 'delete_checkpoint'])(
  'rejects untrimmed names before sending %s',
  async (name) => {
    const editor = await connectedEditor({})
    const result = await editor.client.callTool({
      name,
      arguments: { name: ' draft ' },
    })
    expect(result.isError).toBe(true)
    expect(JSON.stringify(result.content)).toContain('bad_request')
    expect(editor.requests).toEqual([])
  }
)
