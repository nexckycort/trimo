import { strictEqual } from 'node:assert'
import { cpus } from 'node:os'
import { createStore } from 'zustand/vanilla'
import { LOADS, type MakeStore } from './loads.ts'
import { createMiniStore } from './mini-store.ts'

const WARMUP = 30
const SAMPLES = 120
const REPEAT = 10
const CONTROL = process.env.STORE_BENCH_CONTROL === '1'

const timed = (run: () => number) => {
  const start = performance.now()
  const results = Array.from({ length: REPEAT }, run)
  return { ms: (performance.now() - start) / REPEAT, results }
}

const percentile = (sorted: readonly number[], share: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0

const summary = (samples: readonly number[]) => {
  const sorted = [...samples].sort((a, b) => a - b)
  return { median: percentile(sorted, 0.5), p95: percentile(sorted, 0.95) }
}

const measure = (prepare: (make: MakeStore) => () => number) => {
  const zustand = prepare(createStore)
  const mini = prepare(CONTROL ? createStore : createMiniStore)
  const samples = Array.from({ length: WARMUP + SAMPLES }, (_, index) => {
    const first = index % 2 === 0 ? zustand : mini
    const second = index % 2 === 0 ? mini : zustand
    const a = timed(first)
    const b = timed(second)
    strictEqual(a.results.join(), b.results.join())
    return index % 2 === 0
      ? { zustand: a.ms, mini: b.ms }
      : { zustand: b.ms, mini: a.ms }
  }).slice(WARMUP)
  return {
    zustand: summary(samples.map((sample) => sample.zustand)),
    mini: summary(samples.map((sample) => sample.mini)),
  }
}

const micros = (ms: number) => (ms * 1000).toFixed(1)

const runtime = process.versions.bun
  ? `Bun ${process.versions.bun} (JavaScriptCore)`
  : `Node ${process.versions.node} (V8 ${process.versions.v8})`

const rows = LOADS.map((load) => {
  const result = measure(load.prepare)
  return `| ${load.name} | ${load.detail} | ${micros(result.zustand.median)} | ${micros(result.mini.median)} | ${(result.mini.median / result.zustand.median).toFixed(2)} | ${micros(result.zustand.p95)} | ${micros(result.mini.p95)} |`
})

process.stdout.write(
  [
    `${runtime}, ${cpus()[0]?.model ?? 'unknown CPU'}`,
    CONTROL
      ? 'Control: both columns run Zustand'
      : 'Own: bench/store/mini-store.ts',
    `${SAMPLES} samples of ${REPEAT} runs after ${WARMUP} warm-up samples, µs per run`,
    '',
    '| Load | What one run does | Zustand median | Own median | Own / Zustand | Zustand p95 | Own p95 |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: |',
    ...rows,
    '',
  ].join('\n')
)
