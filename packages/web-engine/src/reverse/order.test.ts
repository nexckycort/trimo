import { expect, test } from 'bun:test'
import { keptFromUs, reversedFrames } from './order.ts'

test('reversing GOPs preserves variable frame lengths across GOP and trim boundaries', () => {
  const first = [{ timeUs: 90 }, { timeUs: 124 }]
  const last = [{ timeUs: 177 }, { timeUs: 245 }]
  expect(
    [
      ...reversedFrames(last, 177, 280, 280),
      ...reversedFrames(first, 100, 177, 280),
    ].map((entry) => [entry.frame.timeUs, entry.timestampUs, entry.durationUs])
  ).toEqual([
    [245, 0, 35],
    [177, 35, 68],
    [124, 103, 53],
    [90, 156, 24],
  ])
})

test('a GOP longer than the frame budget reads back only its last frames', () => {
  const decodeOrder = [0, 99, 33, 66, 198, 132, 165, 231]
  expect(keptFromUs(decodeOrder, 0, 231, 3)).toBe(132)
  expect(keptFromUs(decodeOrder, 0, 132, 3)).toBe(33)
  expect(keptFromUs(decodeOrder, 0, 99, 3)).toBe(-Infinity)
  expect(keptFromUs(decodeOrder, 40, 231, 6)).toBe(-Infinity)
})
