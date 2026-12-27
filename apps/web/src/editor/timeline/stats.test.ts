import { expect, test } from 'bun:test'
import { createFrameStats, summarizeFrames } from './stats'

test('a steady run of frames drops none', () => {
  const times = Array.from({ length: 61 }, (_, index) => index * 16.7)
  expect(summarizeFrames(times, [1, 2, 3]).droppedFrames).toBe(0)
})

test('a gap of three frame intervals counts two dropped frames', () => {
  const times = [0, 16.7, 33.4, 83.5, 100.2, 116.9]
  const stats = summarizeFrames(times, [])
  expect(stats.droppedFrames).toBe(2)
  expect(stats.longestGapMs).toBeCloseTo(50.1)
})

test('counts the newest gap when frame timestamps wrap', () => {
  const stats = createFrameStats()
  for (let i = 0; i < 4096; i++) stats.frame(i * 10)
  stats.frame(40950 + 100)
  expect(stats.read()).toMatchObject({
    frames: 4096,
    longestGapMs: 100,
    droppedFrames: 9,
  })
})
