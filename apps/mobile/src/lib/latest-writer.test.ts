import { expect, test } from 'bun:test'
import { createLatestWriter } from './latest-writer'

const harness = () => {
  const written: number[] = []
  const deferred: (() => void)[] = []
  const gate = { open: () => {} }
  const writer = createLatestWriter(
    (value: number) => {
      written.push(value)
      return new Promise<void>((resolve) => {
        gate.open = resolve
      })
    },
    (run) => deferred.push(run)
  )
  return { written, deferred, gate, writer }
}

test('a scheduled value is written when the deferral runs', async () => {
  const { written, deferred, writer } = harness()
  writer.schedule(1)
  expect(written).toEqual([])
  deferred.forEach((run) => run())
  await Promise.resolve()
  expect(written).toEqual([1])
})

test('values scheduled before the deferral runs collapse into the latest', async () => {
  const { written, deferred, writer } = harness()
  writer.schedule(1)
  writer.schedule(2)
  writer.schedule(3)
  expect(deferred).toHaveLength(1)
  deferred.forEach((run) => run())
  await Promise.resolve()
  expect(written).toEqual([3])
})

test('flushing writes at once, without waiting for the deferral', async () => {
  const { written, deferred, writer } = harness()
  writer.schedule(1)
  void writer.flush()
  await Promise.resolve()
  expect(written).toEqual([1])
  deferred.forEach((run) => run())
  await Promise.resolve()
  expect(written).toEqual([1])
})

test('values scheduled during a write are written after it, latest only', async () => {
  const { written, deferred, gate, writer } = harness()
  writer.schedule(1)
  void writer.flush()
  await Promise.resolve()
  writer.schedule(2)
  writer.schedule(3)
  deferred.forEach((run) => run())
  await Promise.resolve()
  expect(written).toEqual([1])
  gate.open()
  await new Promise((resolve) => setTimeout(resolve))
  expect(written).toEqual([1, 3])
})

test('a flush resolves once everything scheduled is on disk', async () => {
  const { written, gate, writer } = harness()
  writer.schedule(1)
  const flushed = writer.flush().then(() => 'flushed')
  await Promise.resolve()
  expect(await Promise.race([flushed, Promise.resolve('writing')])).toBe(
    'writing'
  )
  gate.open()
  expect(await flushed).toBe('flushed')
  expect(written).toEqual([1])
})

test('a failed write does not block the next one', async () => {
  const written: number[] = []
  const writer = createLatestWriter(
    (value: number) => {
      written.push(value)
      return value === 1
        ? Promise.reject(new Error('disk full'))
        : Promise.resolve()
    },
    () => {}
  )
  writer.schedule(1)
  await writer.flush()
  writer.schedule(2)
  await writer.flush()
  expect(written).toEqual([1, 2])
})
