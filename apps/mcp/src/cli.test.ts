import { expect, test } from 'bun:test'
import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import packageJson from '../package.json' with { type: 'json' }

test('bundles a Node CLI that reports its version and directs registration to the standalone binary', async () => {
  const build = Bun.spawn(['bun', 'run', 'build'], { stdout: 'ignore' })
  expect(await build.exited).toBe(0)
  const child = Bun.spawn([process.execPath, 'dist/cli.js', '--version'])
  const output = await new Response(child.stdout).text()
  expect(await child.exited).toBe(0)
  expect(output).toBe(`${packageJson.version}\n`)

  const install = Bun.spawnSync([
    process.execPath,
    'dist/cli.js',
    'mcp',
    'install',
    'codex',
  ])
  expect(install.exitCode).toBe(1)
  expect(install.stderr.toString()).toContain(
    'requires the standalone Trimo binary'
  )
})

test('inspects and saves a one-shot edit without a pairing link', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'trimo-cli-'))
  try {
    const path = join(dir, 'project.json')
    await copyFile(
      new URL('../fixtures/projects/current.json', import.meta.url),
      path
    )
    const edit = Bun.spawnSync([
      process.execPath,
      'src/cli.ts',
      '--project',
      path,
      'call',
      'update_clip',
      '--json',
      '{"clipId":"original-clip","volume":0.25}',
    ])
    expect(edit.exitCode).toBe(0)
    expect(edit.stderr.toString()).toBe('')
    const inspect = Bun.spawnSync([
      process.execPath,
      'src/cli.ts',
      'inspect',
      path,
    ])
    expect(inspect.exitCode).toBe(0)
    expect(inspect.stderr.toString()).toBe('')
    expect(JSON.parse(inspect.stdout.toString())).toMatchObject({
      mode: 'headless',
      project: { clips: [{ volume: 0.25 }] },
    })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('refuses unsupported dry runs before saving a one-shot edit', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'trimo-cli-preview-'))
  try {
    const path = join(dir, 'project.json')
    const fixture = Bun.file(
      new URL('../fixtures/projects/current.json', import.meta.url)
    )
    await Bun.write(path, fixture)
    const edit = Bun.spawnSync([
      process.execPath,
      'src/cli.ts',
      '--project',
      path,
      'call',
      'update_clip',
      '--json',
      JSON.stringify({ clipId: 'original-clip', volume: 0.25, dryRun: true }),
    ])
    expect(edit.exitCode).toBe(1)
    expect(edit.stderr.toString()).toContain(
      'update_clip does not support dryRun'
    )
    expect(await Bun.file(path).text()).toBe(await fixture.text())
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
