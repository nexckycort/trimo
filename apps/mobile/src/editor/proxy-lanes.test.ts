import { expect, test } from 'bun:test'
import { createJobQueue } from '@/lib/job-queue'
import { createProxyLanes } from './proxy-lanes'

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

const setup = () => {
  const queue = createJobQueue()
  const started: string[] = []
  const running = new Map<
    string,
    { done: () => void; fail: (error: Error) => void }
  >()
  const lanes = createProxyLanes<string>({
    runAlone: (task) => queue.run('proxy', task),
    canPair: (item) => !item.startsWith('4k'),
    build: (item) => {
      started.push(item)
      return new Promise<string>((resolve, reject) => {
        const end = (finish: () => void) => {
          running.delete(item)
          finish()
        }
        running.set(item, {
          done: () => end(() => resolve(`${item}.mp4`)),
          fail: (error) => end(() => reject(error)),
        })
      })
    },
  })
  return { lanes, started, running }
}

test('builds one at a time until someone waits for them, then two', async () => {
  const { lanes, running } = setup()
  const all = Promise.all(['a', 'b', 'c'].map(lanes.run))
  await settle()
  expect([...running.keys()]).toEqual(['a'])
  lanes.pair(true)
  expect([...running.keys()]).toEqual(['a', 'b'])
  running.get('a')?.done()
  await settle()
  expect([...running.keys()]).toEqual(['b', 'c'])
  running.get('b')?.done()
  running.get('c')?.done()
  expect(await all).toEqual(['a.mp4', 'b.mp4', 'c.mp4'])
})

test('starts no second one after they stop waiting', async () => {
  const { lanes, running } = setup()
  lanes.pair(true)
  const all = Promise.all(['a', 'b', 'c', 'd'].map(lanes.run))
  await settle()
  expect(running.size).toBe(2)
  lanes.pair(false)
  running.forEach((job) => job.done())
  await settle()
  expect(running.size).toBe(1)
  running.forEach((job) => job.done())
  await settle()
  running.forEach((job) => job.done())
  expect(await all).toHaveLength(4)
})

test('a video that failed next to another one is tried again alone', async () => {
  const { lanes, started, running } = setup()
  lanes.pair(true)
  const all = Promise.allSettled(['a', 'b', 'c'].map(lanes.run))
  await settle()
  const [first = '', second = ''] = started
  running.get(second)?.fail(new Error('no decoder left'))
  await settle()
  expect([...running.keys()]).toEqual([first])
  running.get(first)?.done()
  await settle()
  expect([...running.keys()]).toEqual([second])
  running.get(second)?.fail(new Error('gone'))
  await settle()
  running.forEach((job) => job.done())
  expect((await all).map((result) => result.status).toSorted()).toEqual([
    'fulfilled',
    'fulfilled',
    'rejected',
  ])
})

test('two 4K videos never run together', async () => {
  const { lanes, running } = setup()
  lanes.pair(true)
  const all = Promise.all(['4k-a', '4k-b'].map(lanes.run))
  await settle()
  expect([...running.keys()]).toEqual(['4k-a'])
  running.get('4k-a')?.done()
  await settle()
  running.get('4k-b')?.done()
  expect(await all).toHaveLength(2)
})
