import { expect, test } from 'bun:test'
import { loadThumbnailPasses } from './thumbnail-passes'

const video = { id: 'v', kind: 'video', durationUs: 120_000_000 } as const

test('each video gets a cover before any detailed strip', async () => {
  const calls: string[] = []
  await Promise.all(
    ['a', 'b', 'c'].map((id) =>
      loadThumbnailPasses(
        { ...video, id },
        () => true,
        async (times, step) => {
          calls.push(id + times.length)
          expect(times.at(-1)).toBeLessThan(video.durationUs)
          if (times.length > 1) expect(times[1]).toBe(step)
        }
      )
    )
  )
  expect(calls).toEqual([
    'a1',
    'b1',
    'c1',
    'a8',
    'b8',
    'c8',
    'a60',
    'b60',
    'c60',
  ])
})

test('removed clips skip queued work and photos need only one frame', async () => {
  const calls: number[] = []
  const load = async (times: number[]) => {
    calls.push(times.length)
  }
  await loadThumbnailPasses(video, () => false, load)
  await loadThumbnailPasses({ ...video, kind: 'image' }, () => true, load)
  await loadThumbnailPasses(video, () => calls.length < 2, load)
  expect(calls).toEqual([1, 1])
})

test('short clips skip redundant passes and round the last frame down', async () => {
  const calls: number[][] = []
  await Promise.all(
    [999_999, 1_000_000, 2_000_001].map((durationUs) =>
      loadThumbnailPasses(
        { ...video, durationUs },
        () => true,
        async (times) => {
          calls.push(times)
        }
      )
    )
  )
  expect(calls).toEqual([[0], [0], [0], [0, 1_000_000, 2_000_000]])
})
