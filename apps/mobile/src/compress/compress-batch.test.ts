import { expect, test } from 'bun:test'
import { compressBatch } from './compress-batch'

test('retry resumes at the interrupted video and retains the earlier output', async () => {
  const videos = ['a', 'b', 'c']
  const error = new Error('interrupted')
  const first = await compressBatch(videos, [], async (video) => {
    if (video === 'b') throw error
    return video.toUpperCase()
  })
  expect(first).toEqual({ tag: 'Interrupted', results: ['A'], error })
  const visited: number[] = []
  const next = await compressBatch(
    videos,
    first.results,
    async (video, index) => {
      visited.push(index)
      return video.toUpperCase()
    }
  )
  expect(visited).toEqual([1, 2])
  expect(next).toEqual({ tag: 'Done', results: ['A', 'B', 'C'] })
})
