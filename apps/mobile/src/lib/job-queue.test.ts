import { describe, expect, test } from 'bun:test'
import { createJobQueue } from './job-queue'

const deferred = () => Promise.withResolvers<void>()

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

  test('timeline previews pass queued library covers in order', async () => {
    const queue = createJobQueue()
    const started: string[] = []
    const add = (priority: 'detail' | 'preview', name: string) =>
      queue.run(priority, async () => started.push(name))
    await Promise.all([
      add('detail', 'active cover'),
      add('detail', 'next cover'),
      add('preview', 'first clip'),
      add('preview', 'second clip'),
    ])
    expect(started).toEqual([
      'active cover',
      'first clip',
      'second clip',
      'next cover',
    ])
  })

  test('starts the nearest waiting job of the same priority next', async () => {
    const queue = createJobQueue()
    const blocker = deferred()
    const started: string[] = []
    const add = (priority: 'detail' | 'preview', id: string) =>
      queue.run(priority, async () => started.push(id), id)
    queue.sortBy(
      () =>
        new Map([
          ['far', 30],
          ['near', 0],
          ['middle', 10],
          ['near strip', 0],
        ])
    )
    void queue.run('proxy', () => blocker.promise)
    void add('detail', 'near strip')
    void add('preview', 'unplaced')
    void add('preview', 'far')
    void add('preview', 'middle')
    void add('preview', 'near')
    void queue.run('preview', async () => started.push('no place'))
    blocker.resolve()
    await settle()

    expect(started).toEqual([
      'near',
      'no place',
      'middle',
      'far',
      'unplaced',
      'near strip',
    ])
  })

  test('a move reorders what waits and leaves the running job alone', async () => {
    const queue = createJobQueue()
    const running = deferred()
    const places = { a: 0, b: 1, c: 2, d: 3 }
    const view = { at: 0 }
    const finished: string[] = []
    queue.sortBy(
      () =>
        new Map(
          Object.entries(places).map(([id, at]) => [id, Math.abs(at - view.at)])
        )
    )
    const jobs = Object.keys(places).map((id) =>
      queue.run(
        'preview',
        async () => {
          if (id === 'a') await running.promise
          finished.push(id)
        },
        id
      )
    )
    view.at = 3
    running.resolve()
    await Promise.all(jobs)

    expect(finished).toEqual(['a', 'd', 'c', 'b'])
  })

  test('only the latest order can be dropped, and then jobs run as they came', async () => {
    const queue = createJobQueue()
    const started: string[] = []
    const run = () => {
      started.length = 0
      return Promise.all(
        ['first', 'far', 'near'].map((id) =>
          queue.run('detail', async () => started.push(id), id)
        )
      )
    }
    const dropOld = queue.sortBy(() => new Map())
    const drop = queue.sortBy(
      () =>
        new Map([
          ['far', 9],
          ['near', 1],
        ])
    )
    dropOld()
    await run()
    expect(started).toEqual(['first', 'near', 'far'])

    drop()
    await run()
    expect(started).toEqual(['first', 'far', 'near'])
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

    expect(await failed.catch((error: unknown) => error)).toEqual(
      new Error('no')
    )
    expect(await queue.run('preview', async () => 7)).toBe(7)
  })
})

test('ending playback cannot restart background decoding during a scrub', async () => {
  const queue = createJobQueue()
  const playback = Symbol()
  const scrub = Symbol()
  const started: string[] = []
  queue.hold(true, playback)
  queue.hold(true, scrub)
  queue.hold(true, scrub)
  const preview = queue.run('preview', async () => started.push('thumbnail'))
  queue.hold(false, playback)
  queue.hold(false)
  await queue.run('user', async () => started.push('user'))
  expect(started).toEqual(['user'])
  queue.hold(false, scrub)
  await preview
  expect(started).toEqual(['user', 'thumbnail'])
})
