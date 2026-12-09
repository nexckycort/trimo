import { chmod, mkdir } from 'node:fs/promises'
import packageJson from './package.json' with { type: 'json' }

await mkdir('dist', { recursive: true })
const result = await Bun.build({
  entrypoints: ['src/cli.ts'],
  target: 'node',
  format: 'esm',
  outdir: 'dist',
  banner: { js: '#!/usr/bin/env node' },
  external: ['bufferutil', 'utf-8-validate'],
})
if (!result.success) throw new AggregateError(result.logs, 'Build failed')
await chmod('dist/cli.js', 0o755)
process.stdout.write(`${packageJson.version}\n`)
