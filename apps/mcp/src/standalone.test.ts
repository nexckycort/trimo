import { afterEach, expect, test } from 'bun:test'
import { once } from 'node:events'
import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import {
  getDefaultEnvironment,
  StdioClientTransport,
} from '@modelcontextprotocol/sdk/client/stdio.js'
import { WebSocket } from 'ws'
import { packageVersion } from './package-version.js'
import { fakeEditorHello } from './test-support/fake-editor.js'

const client = new Client({ name: 'binary-smoke-test', version: '1.0.0' })
let dir: string | undefined
let editor: WebSocket | undefined

afterEach(async () => {
  editor?.terminate()
  await client.close()
  if (dir) await rm(dir, { recursive: true, force: true })
})

test('runs the installed binary and pairs over MCP stdio without a runtime on PATH', async () => {
  dir = await mkdtemp(join(tmpdir(), 'trimo-mcp-'))
  const command = join(
    dir,
    process.platform === 'win32' ? 'trimo-mcp.exe' : 'trimo-mcp'
  )
  const prebuilt = process.env.TRIMO_MCP_TEST_BINARY
  if (prebuilt) await copyFile(prebuilt, command)
  if (!prebuilt) {
    const build = Bun.spawn(
      [process.execPath, 'run', 'build:binary', '--outfile', command],
      { stdout: 'inherit', stderr: 'inherit' }
    )
    expect(await build.exited).toBe(0)
  }

  const env = { ...getDefaultEnvironment(), PATH: dir }
  const version = Bun.spawn([command, '--version'], { cwd: dir, env })
  expect(await new Response(version.stdout).text()).toBe(`${packageVersion}\n`)
  expect(await version.exited).toBe(0)

  const transport = new StdioClientTransport({
    command,
    cwd: dir,
    args: ['--no-open'],
    env,
    stderr: 'pipe',
  })
  await client.connect(transport)
  expect(client.getServerVersion()).toEqual({
    name: 'trimo-mcp',
    version: packageVersion,
  })
  const tools = await client.listTools()
  expect(tools.tools.map((tool) => tool.name)).toContain('export_video')

  const pairing = await client.callTool({
    name: 'connect',
    arguments: { wait: false },
  })
  const details = pairing.structuredContent
  if (
    typeof details !== 'object' ||
    !details ||
    !('pairingCode' in details) ||
    typeof details.pairingCode !== 'string'
  )
    throw new Error('Missing the editor pairing code')
  const [port, token] = details.pairingCode.split('.')
  if (!token) throw new Error('Missing the editor pairing token')
  editor = new WebSocket(`ws://127.0.0.1:${port}/trimo`, {
    origin: 'https://trimo-editor.nyv.app',
  })
  await once(editor, 'open')
  const welcome = once(editor, 'message')
  editor.send(JSON.stringify(fakeEditorHello(token)))
  expect(String((await welcome)[0])).toContain('"type":"welcome"')
  const connected = await client.callTool({
    name: 'connect',
    arguments: { wait: false },
  })
  expect(connected.structuredContent).toMatchObject({ connected: true })
}, 30_000)
