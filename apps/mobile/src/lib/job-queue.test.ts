import { describe, expect, test } from 'bun:test'
import { createJobQueue } from './job-queue'

const deferred = () => {
  const handle = { resolve: () => {} }
  const promise = new Promise<void>((resolve) => {
    handle.resolve = resolve
  })
  return { promise, resolve: () => handle.resolve() }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('createJobQueue', () => {
  test('runs one job at a time', async () => {
    const queue = createJobQueue()
    const first = deferred()
    const started: string[] = []
    void queue.run('proxy', () => {
      started.push('first')
      return first.promise
    })
    void queue.run('proxy', async () => {
      started.push('second')
    })
    await settle()

    expect(started).toEqual(['first'])

    first.resolve()
    await settle()

    expect(started).toEqual(['first', 'second'])
  })

  test('starts the most urgent waiting job next', async () => {
    const queue = createJobQueue()
    const blocker = deferred()
    const started: string[] = []
    void queue.run('proxy', () => blocker.promise)
    void queue.run('proxy', async () => {
      started.push('proxy')
    })
    void queue.run('preview', async () => {
      started.push('preview')
    })
    void queue.run('user', async () => {
      started.push('user')
    })
    blocker.resolve()
    await settle()

    expect(started).toEqual(['user', 'preview', 'proxy'])
  })

  test('holds background jobs but not user jobs', async () => {
    const queue = createJobQueue()
    const started: string[] = []
    queue.hold(true)
    void queue.run('proxy', async () => {
      started.push('proxy')
    })
    void queue.run('user', async () => {
      started.push('user')
    })
    await settle()

    expect(started).toEqual(['user'])

    queue.hold(false)
    await settle()

    expect(started).toEqual(['user', 'proxy'])
  })

  test('passes on the result and keeps going after a failure', async () => {
    const queue = createJobQueue()
    const failed = queue.run('preview', () => Promise.reject(new Error('no')))

    await expect(failed).rejects.toThrow('no')
    expect(await queue.run('preview', async () => 7)).toBe(7)
  })
})
