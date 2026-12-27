import { expect, test } from 'bun:test'
import {
  createPlan,
  cutIndexAt,
  firstFrameIndexFrom,
  frameCovers,
  frameIndexAt,
  keyframeSkipsDecode,
  needsSeek,
  pickStream,
  planAt,
  planCuts,
  sourceTimeAt,
} from './scheduling.ts'

test('catching up requires a useful time advance even when a keyframe has a distant file offset', () => {
  const keyframe = {
    sequenceNumber: 9_000_000,
    microsecondTimestamp: 1_000_000,
  }
  expect(
    keyframeSkipsDecode(keyframe.microsecondTimestamp, 966_667, 1_800_000)
  ).toBe(false)
  expect(
    keyframeSkipsDecode(keyframe.microsecondTimestamp, 700_000, 900_000)
  ).toBe(false)
  expect(
    keyframeSkipsDecode(keyframe.microsecondTimestamp, 700_000, 1_800_000)
  ).toBe(true)
})

test('a cut starts on the decoded frame that covers its in-point', () => {
  const prefetched = [
    { timestamp: 0, duration: 33_333 },
    { timestamp: 166_667, duration: 33_333 },
    { timestamp: 633_333, duration: 33_333 },
  ]
  expect(firstFrameIndexFrom(prefetched, 700_000)).toBe(-1)
  const next = (timestamp: number) => [
    ...prefetched,
    { timestamp, duration: 33_333 },
    { timestamp: timestamp + 33_333, duration: 33_333 },
  ]
  expect(firstFrameIndexFrom(next(700_000), 700_000)).toBe(3)
  expect(firstFrameIndexFrom(next(700_000), 710_000)).toBe(3)
  expect(firstFrameIndexFrom(next(700_000), 733_332)).toBe(3)
  expect(firstFrameIndexFrom(next(733_333), 700_000)).toBe(3)
})

test('an in-point inside the last decoded frame uses that frame', () => {
  expect(
    firstFrameIndexFrom(
      [
        { timestamp: 7_933_333, duration: 33_333 },
        { timestamp: 7_966_667, duration: 33_333 },
      ],
      7_970_000
    )
  ).toBe(1)
})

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

test('the decode plan warms the next cut only inside the lookahead', () => {
  const plan = createPlan()
  expect(planAt(plan, cuts, 1_000_000, 350_000)).toEqual({
    index: 0,
    sourceUs: 4_000_000,
    next: -1,
  })
  expect(planAt(plan, cuts, 1_200_000, 350_000).next).toBe(1)
  expect(planAt(plan, cuts, 3_400_000, 350_000)).toMatchObject({
    index: 1,
    next: -1,
  })
  expect(planAt(plan, cuts, 3_500_000, 350_000)).toEqual({
    index: -1,
    sourceUs: 0,
    next: -1,
  })
})

test('a stream decodes forward to a near target and seeks to a far or earlier one', () => {
  const buffered = { startUs: 1_000_000, endUs: 1_200_000 }
  expect(needsSeek(buffered, 1_100_000)).toBe(false)
  expect(needsSeek(buffered, 1_700_000)).toBe(false)
  expect(needsSeek(buffered, 1_700_001)).toBe(true)
  expect(needsSeek(buffered, 999_999)).toBe(true)
})

const headingTo = (seekUs: number, decodedUs: number) => ({
  startUs: decodedUs,
  endUs: decodedUs,
  seekTargetUs: seekUs,
})

test('a stream still decoding from a keyframe toward its seek target is left alone', () => {
  expect(needsSeek(headingTo(7_819_680, 6_000_000), 7_819_680)).toBe(false)
  expect(needsSeek(headingTo(7_819_680, 7_000_000), 7_850_000)).toBe(false)
})

test('an edit reuses the stream already buffered at the target before one that must seek', () => {
  const far = { source: 'a', startUs: 0, endUs: 200_000, usedAt: 0 }
  const near = { source: 'a', startUs: 5_000_000, endUs: 5_200_000, usedAt: 0 }
  const other = { source: 'b', startUs: 5_000_000, endUs: 5_200_000, usedAt: 0 }
  const streams = [far, near, other]
  expect(pickStream(streams, 'a', 5_100_000, 1)).toBe(1)
  expect(pickStream(streams, 'a', 9_000_000, 1)).toBe(0)
  expect(pickStream(streams, 'c', 0, 1)).toBe(-1)
  expect(
    pickStream(
      [{ source: 'a', startUs: 4_600_000, endUs: 4_900_000, usedAt: 0 }, near],
      'a',
      5_100_000,
      1
    )
  ).toBe(1)
})

test('two needs of one source in the same tick get different streams', () => {
  const claimed = {
    source: 'a',
    startUs: 5_000_000,
    endUs: 5_200_000,
    usedAt: 3,
  }
  const spare = { source: 'a', startUs: 0, endUs: 200_000, usedAt: 2 }
  expect(pickStream([claimed, spare], 'a', 5_100_000, 3)).toBe(1)
  expect(pickStream([claimed], 'a', 5_100_000, 3)).toBe(-1)
})
