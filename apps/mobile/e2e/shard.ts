import timings from './timings.json' with { type: 'json' }

const ON_DEMAND = new Set([
  'tests/gallery-ios.e2e.ts',
  'tests/layer-matrix.e2e.ts',
])

const [shard = 1, shards = 1] = (Bun.argv[2] ?? '').split('/').map(Number)
const seconds: Record<string, number> = timings
const files = [
  ...new Bun.Glob('tests/*.e2e.ts').scanSync(import.meta.dirname),
].filter((file) => !ON_DEMAND.has(file))
const cost = (file: string) => seconds[file] ?? 60

const loads = files
  .sort((a, b) => cost(b) - cost(a) || a.localeCompare(b))
  .reduce(
    (current, file) => {
      const lightest = current.reduce((least, load) =>
        load.seconds < least.seconds ? load : least
      )
      lightest.seconds += cost(file)
      lightest.files.push(file)
      return current
    },
    Array.from({ length: shards }, () => ({
      seconds: 0,
      files: [] as string[],
    }))
  )

console.log(loads[shard - 1]?.files.join(' '))
