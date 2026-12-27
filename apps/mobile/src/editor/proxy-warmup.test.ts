import { expect, test } from 'bun:test'
import type { Asset } from '@trimo/core'
import { createJobQueue } from '../lib/job-queue'
import { createProxyWarmup, nextWarmupVideo } from './proxy-warmup'

const video: Asset = {
  kind: 'video',
  uri: 'file:///media/a.mp4',
  id: 'a',
  durationUs: 4_000_000,
  width: 1920,
  height: 1080,
}

const setup = () => {
  const queue = createJobQueue()
  const gate = Promise.withResolvers<string | null>()
  const started: string[] = []
  const removed: string[] = []
  const warmup = createProxyWarmup(
    queue,
    (asset) => {
      started.push(asset.id)
      return gate.promise
    },
    (assets) => removed.push(...assets.map((asset) => asset.id))
  )
  return { queue, gate, started, removed, warmup }
}

test('the editor can reuse an in-flight proxy without starting a second job', async () => {
  const { warmup, gate, started, removed } = setup()
  warmup.start(video)
  warmup.start(video)
  const job = warmup.get(video.id)
  gate.resolve('file:///proxies/a.mp4')
  expect(await job).toBe('file:///proxies/a.mp4')
  expect(started).toEqual(['a'])
  expect(warmup.get(video.id)).toBeUndefined()
  expect(removed).toEqual([])
})

test('discarding a queued pick avoids reading the deleted source', async () => {
  const { queue, warmup, started, removed } = setup()
  queue.hold(true)
  warmup.start(video)
  const job = warmup.get(video.id)
  warmup.discard([video])
  expect(removed).toEqual(['a'])
  queue.hold(false)
  expect(await job).toBeNull()
  expect(started).toEqual([])
})

for (const uri of ['file:///proxies/a.mp4', null]) {
  test(`discard waits for the running proxy to settle with ${uri}`, async () => {
    const { warmup, gate, started, removed } = setup()
    warmup.start(video)
    const job = warmup.get(video.id)
    await Promise.resolve()
    expect(started).toEqual(['a'])
    warmup.discard([video, { ...video, id: 'b' }])
    expect(warmup.get(video.id)).toBeUndefined()
    expect(removed).toEqual(['b'])
    gate.resolve(uri)
    await job
    expect(removed).toEqual(['b', 'a'])
  })
}

test('photos, unknown durations and long clips do not start speculative work', () => {
  const { warmup } = setup()
  warmup.start(undefined)
  warmup.start({ ...video, kind: 'image' })
  warmup.start({ ...video, durationUs: 0 })
  warmup.start({ ...video, durationUs: 10_000_001 })
  expect(warmup.get(video.id)).toBeUndefined()
})

test('the second video shares the ten-second limit with the first', () => {
  const second = { ...video, id: 'b', durationUs: 6_000_000 }
  expect(nextWarmupVideo(video, second)).toBe(second)
  expect(
    nextWarmupVideo(video, { ...second, durationUs: 6_000_001 })
  ).toBeUndefined()
  expect(nextWarmupVideo(undefined, second)).toBeUndefined()
  expect(nextWarmupVideo(video, { ...second, kind: 'image' })).toBeUndefined()
})

test('abandoning two picks cleans the waiting one before the active one', async () => {
  const { warmup, gate, started, removed } = setup()
  const second = { ...video, id: 'b' }
  warmup.start(video)
  warmup.start(second)
  const pending = warmup.get(second.id)
  await Promise.resolve()
  warmup.discard([video, second])
  expect(removed).toEqual(['b'])
  gate.resolve('file:///proxies/a.mp4')
  expect(await pending).toBeNull()
  expect(started).toEqual(['a'])
  expect(removed).toEqual(['b', 'a'])
})

test('replacing the first slot can withdraw the second without deleting its file', async () => {
  const { queue, warmup, gate, started, removed } = setup()
  queue.hold(true)
  const second = { ...video, id: 'b', durationUs: 6_000_000 }
  const cancel = warmup.start(nextWarmupVideo(video, second))
  const previous = warmup.get('b')
  expect(
    nextWarmupVideo({ ...video, durationUs: 8_000_000 }, second)
  ).toBeUndefined()
  cancel?.()
  expect(warmup.get('b')).toBeUndefined()
  warmup.start(second)
  const current = warmup.get('b')
  queue.hold(false)
  gate.resolve('file:///proxies/b.mp4')
  expect(await previous).toBeNull()
  expect(await current).toBe('file:///proxies/b.mp4')
  expect(started).toEqual(['b'])
  expect(removed).toEqual([])
})
