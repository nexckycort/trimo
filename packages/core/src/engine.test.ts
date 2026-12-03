import { describe, expect, test } from 'bun:test'
import { toEngineTimeline } from './engine.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'

describe('toEngineTimeline', () => {
  test('flattens clips into positioned segments', () => {
    const timeline = toEngineTimeline(
      projectWith(videoAsset('a', 1_000_000), videoAsset('b', 2_000_000))
    )

    expect(timeline.schemaVersion).toBe(1)
    expect(timeline.durationUs).toBe(3_000_000)
    expect(timeline.segments).toEqual([
      {
        clipId: 'clip-a',
        uri: 'file:///media/a.mp4',
        kind: 'video',
        startUs: 0,
        inUs: 0,
        outUs: 1_000_000,
        sourceDurationUs: 1_000_000,
      },
      {
        clipId: 'clip-b',
        uri: 'file:///media/b.mp4',
        kind: 'video',
        startUs: 1_000_000,
        inUs: 0,
        outUs: 2_000_000,
        sourceDurationUs: 2_000_000,
      },
    ])
  })

  test('an empty project has no duration', () => {
    expect(toEngineTimeline(projectWith()).durationUs).toBe(0)
  })

  test('plays proxies when they exist', () => {
    const timeline = toEngineTimeline(
      projectWith(videoAsset('a', 1_000_000), videoAsset('b', 1_000_000)),
      { a: 'file:///proxies/a.mp4' }
    )

    expect(timeline.segments.map((segment) => segment.uri)).toEqual([
      'file:///proxies/a.mp4',
      'file:///media/b.mp4',
    ])
  })
})
