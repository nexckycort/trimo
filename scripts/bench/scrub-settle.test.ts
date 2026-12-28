import { expect, test } from 'bun:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const run = async (events: string[], mode = '--uhd-long') => {
  const trace = Bun.file(join(tmpdir(), `scrub-${crypto.randomUUID()}.trace`))
  await Bun.write(
    trace,
    events
      .map(
        (event, index) =>
          `1.${String(index).padStart(3, '0')}: tracing_mark_write: ${event}|1`
      )
      .join('\n')
  )
  try {
    return Bun.spawnSync([
      process.execPath,
      join(import.meta.dir, 'scrub-settle.ts'),
      ...(mode ? [mode] : []),
      trace.name!,
    ])
  } finally {
    await trace.delete()
  }
}

const pair = (name: string, pid = 7) => [
  `S|${pid}|trimo:${name}`,
  `F|${pid}|trimo:${name}`,
]
const proxy = 'S|7|trimo:proxy'
const burst = (rows: string[]) => run([proxy, ...rows], '--uhd-burst')
const releases = Array.from({ length: 5 }, () => pair('scrub-settle')).flat()

test('counts a timeout before release and excludes the setup process', async () => {
  const result = await run([
    ...pair('seek', 6),
    ...pair('seek-timeout', 6),
    proxy,
    'S|7|trimo:seek',
    ...pair('seek-timeout'),
    'F|7|trimo:seek',
    ...releases,
  ])
  expect(result.exitCode).toBe(0)
  const output = result.stdout.toString()
  expect(output).toContain('seeks: 1,')
  expect(output).toContain('beforeReleaseTimeouts: 1,')
  expect(output).toContain('timeoutMarkers: 1,')
  expect(output).toContain('within100: 4,')
})

test('requires five complete releases in one process before the first proxy finishes', async () => {
  const invalid = [
    releases,
    [proxy, ...releases.slice(2)],
    [proxy, ...releases.slice(0, 8), ...pair('scrub-settle', 8)],
    [proxy, ...releases.slice(0, 9), 'F|7|trimo:proxy', ...releases.slice(9)],
  ]
  const results = await Promise.all(invalid.map((events) => run(events)))
  results.forEach((result) => expect(result.exitCode).not.toBe(0))
})

test('standard traces still measure the release interval only', async () => {
  const result = await run([...pair('seek-timeout'), ...releases], '')
  expect(result.exitCode).toBe(0)
  expect(result.stdout.toString()).toContain('within100: 5,')
})

test('burst traces require 30 seeks and releases before the first proxy finishes', async () => {
  const events = Array.from({ length: 30 }, () => [
    ...pair('seek'),
    ...pair('scrub-settle'),
  ]).flat()
  const result = await burst([
    ...events.slice(0, 1),
    ...pair('work'),
    ...events.slice(1),
  ])
  expect(result.exitCode).toBe(0)
  expect(result.stdout.toString()).toMatch(
    /firstThreeSeekMediansMs: \[\s*"3.0", "1.0", "1.0"\s*\]/
  )
  expect((await burst(events.slice(2))).exitCode).not.toBe(0)
  expect((await burst(events.slice(4))).exitCode).not.toBe(0)
  expect((await burst([...pair('seek'), ...events])).exitCode).not.toBe(0)
  expect((await burst(['F|7|trimo:proxy', ...events])).exitCode).not.toBe(0)
})
