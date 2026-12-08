import { expect, mock, test } from 'bun:test'

const started: string[] = []
const finish = new Map<string, (file: File) => void>()

void mock.module('@trimo/web-engine', () => ({
  createProxy: (assetId: string) =>
    new Promise<File>((resolve) => {
      started.push(assetId)
      finish.set(assetId, resolve)
    }),
}))

const { cancelProxies, pendingProxy, queueProxy } =
  await import('./proxy-queue')

const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

test('proxies are built one at a time and a cancelled one never starts', async () => {
  const first = queueProxy('a', new Blob())
  const second = queueProxy('b', new Blob())
  const third = queueProxy('c', new Blob())
  await settled()
  expect(started).toEqual(['a'])

  const running = cancelProxies(new Set(['a', 'b']))
  finish.get('a')?.(new File([], 'a.mp4'))
  expect((await running)?.name).toBe('a.mp4')
  expect((await first)?.name).toBe('a.mp4')
  expect(await second).toBeNull()

  await settled()
  expect(started).toEqual(['a', 'c'])
  finish.get('c')?.(new File([], 'c.mp4'))
  expect((await third)?.name).toBe('c.mp4')
})

test('a queued proxy can be awaited until it is built', async () => {
  const proxy = queueProxy('d', new Blob())
  expect(pendingProxy('d')).toBe(proxy)
  await settled()
  finish.get('d')?.(new File([], 'd.mp4'))
  expect((await pendingProxy('d'))?.name).toBe('d.mp4')
  await settled()
  expect(pendingProxy('d')).toBeNull()
})
