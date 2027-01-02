import { expect, test } from 'bun:test'
import { createUpdateRecheck } from './update-recheck'

const HOUR = 3_600_000

test('the launch is left alone and later checks are an hour apart', async () => {
  const calls: number[] = []
  const recheck = createUpdateRecheck(async () => calls.push(1), 1000)
  await recheck(1000)
  await recheck(1000 + HOUR - 1)
  expect(calls).toHaveLength(0)
  await recheck(1000 + HOUR)
  await recheck(1000 + HOUR * 2 - 1)
  expect(calls).toHaveLength(1)
  await recheck(1000 + HOUR * 2)
  expect(calls).toHaveLength(2)
})

test('two returns at once share a single check', async () => {
  const calls: number[] = []
  const recheck = createUpdateRecheck(async () => calls.push(1), 0)
  await Promise.all([recheck(HOUR), recheck(HOUR)])
  expect(calls).toHaveLength(1)
})

test('a check without connection is tried again on the next return', async () => {
  const calls: number[] = []
  const recheck = createUpdateRecheck(async () => {
    calls.push(1)
    throw new Error('offline')
  }, 0)
  await recheck(HOUR)
  await recheck(HOUR + 1)
  expect(calls).toHaveLength(2)
})
