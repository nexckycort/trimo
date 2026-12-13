import { afterAll, beforeAll, expect, test } from 'bun:test'
import { once } from 'node:events'
import {
  chmod,
  copyFile,
  mkdtemp,
  realpath,
  rm,
  symlink,
} from 'node:fs/promises'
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
let dir: string
let command: string
let editor: WebSocket | undefined

afterAll(async () => {
  editor?.terminate()
  await client.close()
  if (dir) await rm(dir, { recursive: true, force: true })
})

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'trimo mcp-'))
  command = join(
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
}, 30_000)

test('runs the installed binary and pairs over MCP stdio without a runtime on PATH', async () => {
  const env = { ...getDefaultEnvironment(), PATH: dir }
  const version = Bun.spawn([command, '--version'], { cwd: dir, env })
  expect(await new Response(version.stdout).text()).toBe(`${packageVersion}\n`)
  expect(await version.exited).toBe(0)

  const transport = new StdioClientTransport({
    command,
    cwd: dir,
    env: { ...env, TRIMO_MCP_OPEN: '0' },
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

test('prints install help and reports a missing MCP client or invalid target', () => {
  const env = { ...getDefaultEnvironment(), PATH: dir }
  const help = Bun.spawnSync([command, 'mcp', 'install', '--help'], {
    cwd: dir,
    env,
  })
  expect(help.exitCode).toBe(0)
  expect(help.stdout.toString()).toContain('trimo mcp install <codex|claude>')
  expect(help.stderr.toString()).toBe('')

  const missing = Bun.spawnSync([command, 'mcp', 'install', 'codex'], {
    cwd: dir,
    env,
  })
  expect(missing.exitCode).toBe(1)
  expect(missing.stderr.toString()).toBe(
    "Could not find 'codex' on PATH. Install the Codex CLI and try again.\n"
  )

  const invalid = Bun.spawnSync([command, 'mcp', 'install', 'other'], {
    cwd: dir,
    env,
  })
  expect(invalid.exitCode).toBe(1)
  expect(invalid.stderr.toString()).toBe(
    'Usage: trimo mcp install <codex|claude>\n'
  )
})

test('installs the bundled editing skill without replacing a customized copy', async () => {
  const skills = join(dir, 'skills')
  const args = [command, 'skill', 'install', 'codex', '--directory', skills]
  const target = join(skills, 'trimo-editing', 'SKILL.md')
  const install = Bun.spawnSync(args, { cwd: dir })
  expect(install.exitCode).toBe(0)
  const skill = await Bun.file(target).text()
  expect(skill).toContain('name: trimo-editing')
  expect(skill).toContain('dryRun')
  expect(Bun.spawnSync(args, { cwd: dir }).exitCode).toBe(0)
  await Bun.write(target, 'Personal version')
  expect(Bun.spawnSync(args, { cwd: dir }).exitCode).toBe(1)
  expect(await Bun.file(target).text()).toBe('Personal version')
})

test.skipIf(process.platform === 'win32')(
  'registers through the client CLI with stdin closed and the real binary path as one argument',
  async () => {
    const alias = join(dir, 'trimo')
    await symlink('trimo-mcp', alias)
    const stub =
      '#!/bin/sh\nif IFS= read -r line; then exit 9; fi\nprintf "%s\\n" "$@"\n'
    await Promise.all(
      ['codex', 'claude'].map(async (clientName) => {
        await Bun.write(join(dir, clientName), stub)
        await chmod(join(dir, clientName), 0o755)
      })
    )
    const env = { ...getDefaultEnvironment(), PATH: dir }
    const stdin = Buffer.from('should not reach the client\n')
    const codex = Bun.spawnSync(['./trimo', 'mcp', 'install', 'codex'], {
      cwd: dir,
      env,
      stdin,
    })
    const claude = Bun.spawnSync(['trimo', 'mcp', 'install', 'claude'], {
      cwd: dir,
      env,
      stdin,
    })
    const binary = await realpath(command)
    const next =
      'Trimo MCP registered. Restart your client, ask it to use connect, then approve the connection in Trimo.'
    expect(codex.exitCode).toBe(0)
    expect(codex.stdout.toString().trimEnd().split('\n')).toEqual([
      'mcp',
      'add',
      'trimo',
      '--',
      binary,
      next,
    ])
    expect(codex.stderr.toString()).toBe('')
    expect(claude.exitCode).toBe(0)
    expect(claude.stdout.toString().trimEnd().split('\n')).toEqual([
      'mcp',
      'add',
      '--transport',
      'stdio',
      '--scope',
      'user',
      'trimo',
      '--',
      binary,
      next,
    ])
    expect(claude.stderr.toString()).toBe('')

    await Bun.write(
      join(dir, 'claude'),
      '#!/bin/sh\nprintf "client error\\n" >&2\nexit 7\n'
    )
    const failed = Bun.spawnSync([alias, 'mcp', 'install', 'claude'], {
      cwd: dir,
      env,
    })
    expect(failed.exitCode).toBe(7)
    expect(failed.stdout.toString()).toBe('')
    expect(failed.stderr.toString()).toBe(
      'client error\nCould not register Trimo with claude (exit 7).\n'
    )
  }
)
