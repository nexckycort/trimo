import path from 'node:path'
import { Glob } from 'bun'

type Stats = { minimum: number; maximum: number; median: number }

type Report = {
  context: { build: { model: string; version: { sdk: number } } }
  benchmarks: {
    name: string
    metrics: Record<string, Stats>
    sampledMetrics?: Record<string, { P50: number; P90: number; P99: number }>
  }[]
}

const dir = process.argv[2]
if (!dir) throw new Error('usage: summarize.ts <results dir>')

const files = await Array.fromAsync(
  new Glob('**/*benchmarkData.json').scan({ cwd: dir })
)
const reports = await Promise.all(
  [...files].sort().map(async (file) => {
    const report: Report = await Bun.file(path.join(dir, file)).json()
    return {
      device: `${report.context.build.model} (API ${report.context.build.version.sdk})`,
      benchmarks: report.benchmarks,
    }
  })
)

const round = (value: number) =>
  value >= 100 ? value.toFixed(0) : value.toFixed(1)

const cells = new Map<string, string>(
  reports.flatMap((report) =>
    report.benchmarks.flatMap((benchmark) => [
      ...Object.entries(benchmark.metrics).map(
        ([metric, stats]) =>
          [
            `${benchmark.name} | ${metric} | ${report.device}`,
            `${round(stats.median)} (${round(stats.minimum)}–${round(stats.maximum)})`,
          ] satisfies [string, string]
      ),
      ...Object.entries(benchmark.sampledMetrics ?? {}).map(
        ([metric, stats]) =>
          [
            `${benchmark.name} | ${metric} | ${report.device}`,
            `P50 ${round(stats.P50)}, P90 ${round(stats.P90)}, P99 ${round(stats.P99)}`,
          ] satisfies [string, string]
      ),
    ])
  )
)

const devices = [...new Set(reports.map((report) => report.device))]
const rows = [
  ...new Set(
    [...cells.keys()].map((key) => key.split(' | ').slice(0, 2).join(' | '))
  ),
]

console.log(`| Benchmark | Metric | ${devices.join(' | ')} |`)
console.log(`| --- | --- | ${devices.map(() => '---').join(' | ')} |`)
rows.forEach((row) =>
  console.log(
    `| ${row} | ${devices.map((device) => cells.get(`${row} | ${device}`) ?? '').join(' | ')} |`
  )
)

const lossy = reports.flatMap((report) =>
  report.benchmarks
    .filter((benchmark) => (benchmark.metrics.traceLostCpus?.maximum ?? 0) > 0)
    .map((benchmark) => `${benchmark.name} on ${report.device}`)
)
if (lossy.length > 0)
  console.log(
    `\nThe trace lost kernel events in ${lossy.join(', ')}: its frame numbers are not valid.`
  )
