import { expect, test } from 'bun:test'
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
