import { expect, test } from 'bun:test'
import packageJson from '../package.json' with { type: 'json' }

test('prints the package manifest version', async () => {
  const child = Bun.spawn([process.execPath, 'src/cli.ts', '--version'])
  const output = await new Response(child.stdout).text()
  expect(await child.exited).toBe(0)
  expect(output).toBe(`${packageJson.version}\n`)
})
