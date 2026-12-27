import path from 'node:path'

const root = path.resolve(import.meta.dir, '../..')
const baselinePath = path.join(root, 'comments-baseline.json')
const projects = [
  'apps/mcp',
  'apps/mobile',
  'apps/mobile/e2e',
  'apps/web',
  'packages/agent',
  'packages/core',
  'packages/i18n',
  'packages/theme',
  'packages/web-audio',
  'packages/web-engine',
]

const counts = new Map<string, number>()
for (const project of projects) {
  const output = await Bun.$`bun lint --format=json`
    .cwd(path.join(root, project))
    .env({ ...process.env, COMMENTS_BASELINE_OFF: '1' })
    .nothrow()
    .text()
  const report: { diagnostics: { code: string; filename: string }[] } =
    JSON.parse(output.slice(output.indexOf('{')))
  report.diagnostics
    .filter((diagnostic) => diagnostic.code === 'trimo(no-comments)')
    .forEach((diagnostic) => {
      const file = path.join(project, diagnostic.filename)
      counts.set(file, (counts.get(file) ?? 0) + 1)
    })
}

const previous: Record<string, number> = await Bun.file(baselinePath).json()
const grown = [...counts].filter(
  ([file, count]) => count > (previous[file] ?? 0)
)
if (grown.length > 0) {
  console.error('Comments can only go down. These files gained comments:')
  grown.forEach(([file, count]) =>
    console.error(`  ${file}: ${previous[file] ?? 0} → ${count}`)
  )
  process.exit(1)
}

const next = Object.fromEntries(
  [...counts].sort(([a], [b]) => a.localeCompare(b))
)
await Bun.write(baselinePath, `${JSON.stringify(next, null, 2)}\n`)
console.log(
  `${Object.values(next).reduce((sum, count) => sum + count, 0)} comments in ${counts.size} files`
)
