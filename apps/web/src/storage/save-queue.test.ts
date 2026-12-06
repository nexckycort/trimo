import { expect, test } from 'bun:test'
import { createSaveQueue, type Timers } from './save-queue'

const harness = () => {
  const clock = { now: 0, nextId: 1 }
  const timers = new Map<number, { at: number; run: () => void }>()
  const fake: Timers = {
    set: (run, ms) => {
      const id = clock.nextId++
      timers.set(id, { at: clock.now + ms, run })
      return id
    },
    clear: (id) => void timers.delete(id),
  }
  const advance = async (ms: number) => {
    clock.now += ms
    ;[...timers.entries()]
      .filter(([, timer]) => timer.at <= clock.now)
      .forEach(([id, timer]) => {
        timers.delete(id)
        timer.run()
      })
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  const written: number[] = []
  const queue = createSaveQueue(
    async (value: number) => void written.push(value),
    { delayMs: 300, maxWaitMs: 1000 },
    fake
  )
  return { queue, written, advance, timers }
}

test('a burst of edits is written once, after the edits pause', async () => {
  const { queue, written, advance } = harness()
  queue.schedule(1)
  await advance(100)
  queue.schedule(2)
  await advance(100)
  queue.schedule(3)
  await advance(299)
  expect(written).toEqual([])
  await advance(1)
  expect(written).toEqual([3])
})

test('edits that never pause are still written by the deadline', async () => {
  const { queue, written, advance } = harness()
  const edits = Array.from({ length: 6 }, (_, index) => index + 1)
  await edits.reduce(
    (previous, value) =>
      previous.then(() => {
        queue.schedule(value)
        return advance(200)
      }),
    Promise.resolve()
  )
  expect(written).toEqual([5])
})

test('flushing writes the latest value at once and cancels the timers', async () => {
  const { queue, written, timers } = harness()
  queue.schedule(1)
  queue.schedule(2)
  await queue.flush()
  expect(written).toEqual([2])
  expect(timers.size).toBe(0)
})

test('nothing pending means nothing is written', async () => {
  const { queue, written } = harness()
  await queue.flush()
  expect(written).toEqual([])
})

test('writes never overlap: a value scheduled mid-write waits for it', async () => {
  const order: string[] = []
  const gate = { open: () => {} }
  const queue = createSaveQueue(
    (value: number) => {
      order.push(`start ${value}`)
      return new Promise<void>((resolve) => {
        gate.open = () => {
          order.push(`end ${value}`)
          resolve()
        }
      })
    },
    { delayMs: 0, maxWaitMs: 0 },
    { set: () => 0, clear: () => {} }
  )
  queue.schedule(1)
  const first = queue.flush()
  await Promise.resolve()
  queue.schedule(2)
  const second = queue.flush()
  await Promise.resolve()
  expect(order).toEqual(['start 1'])
  gate.open()
  await first
  await Promise.resolve()
  gate.open()
  await second
  expect(order).toEqual(['start 1', 'end 1', 'start 2', 'end 2'])
})

test('a failed write does not stop later ones', async () => {
  const written: number[] = []
  const queue = createSaveQueue(
    async (value: number) => {
      if (value === 1) throw new Error('disk full')
      written.push(value)
    },
    { delayMs: 0, maxWaitMs: 0 },
    { set: () => 0, clear: () => {} }
  )
  queue.schedule(1)
  await queue.flush()
  queue.schedule(2)
  await queue.flush()
  expect(written).toEqual([2])
})

test('a save that falls due mid-gesture waits for the gesture to end', async () => {
  const { queue, written, advance } = harness()
  queue.schedule(1)
  queue.hold(true)
  await advance(1000)
  expect(written).toEqual([])
  queue.schedule(2)
  await advance(1000)
  expect(written).toEqual([])
  queue.hold(false)
  await advance(0)
  expect(written).toEqual([2])
})

test('closing the project writes even mid-gesture', async () => {
  const { queue, written } = harness()
  queue.hold(true)
  queue.schedule(1)
  await queue.flush()
  expect(written).toEqual([1])
})
