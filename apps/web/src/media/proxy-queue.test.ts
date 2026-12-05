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

const { cancelProxies, queueProxy } = await import('./proxy-queue')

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
