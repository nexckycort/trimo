import { expect, test } from 'bun:test'
import {
  cutIndexAt,
  frameCovers,
  frameIndexAt,
  planCuts,
  sourceTimeAt,
} from './scheduling.ts'

const cuts = planCuts([
  {
    uri: 'a.mp4',
    kind: 'video',
    inUs: 2_000_000,
    outUs: 5_000_000,
    startUs: 0,
    speed: 2,
  },
  {
    uri: 'b.mp4',
    kind: 'video',
    inUs: 500_000,
    outUs: 1_500_000,
    startUs: 1_500_000,
    speed: 0.5,
  },
])

test('the outgoing cut owns time up to the next cut and never reads past its trim', () => {
  expect(cutIndexAt(cuts, 1_499_999)).toBe(0)
  expect(sourceTimeAt(cuts[0]!, 1_499_999)).toBe(4_999_998)
  expect(cutIndexAt(cuts, 1_500_000)).toBe(1)
  expect(cuts[1]!.uri).toBe('b.mp4')
  expect(sourceTimeAt(cuts[1]!, 1_500_000)).toBe(500_000)
  expect(sourceTimeAt(cuts[1]!, 2_500_000)).toBe(1_000_000)
  expect(sourceTimeAt(cuts[1]!, 3_499_999)).toBe(1_499_999)
  expect(cutIndexAt(cuts, 3_500_000)).toBe(-1)
})

test('a composition time before a placed cut or in a gap has no source', () => {
  expect(cutIndexAt(cuts.slice(1), 1_499_999)).toBe(-1)
  expect(cutIndexAt([], 0)).toBe(-1)
})

test('a seek selects the newest frame at or before the source time with end-exclusive coverage', () => {
  const frames = [
    { timestamp: 100, duration: 30 },
    { timestamp: 140, duration: null },
    { timestamp: 200, duration: 30 },
  ]
  expect(frameIndexAt([], 150)).toBe(-1)
  expect(frameIndexAt(frames, 99)).toBe(-1)
  expect(frameIndexAt(frames, 140)).toBe(1)
  expect(frameIndexAt(frames, 199)).toBe(1)
  expect(frameCovers(frames[1]!, frames[2], 199)).toBe(true)
  expect(frameCovers(frames[1]!, frames[2], 200)).toBe(false)
  expect(frameCovers(frames[2]!, undefined, 230)).toBe(false)
})
