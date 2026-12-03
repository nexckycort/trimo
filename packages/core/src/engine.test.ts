import { describe, expect, test } from 'bun:test'
import { toEngineTimeline } from './engine.ts'
import {
  audioAsset,
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'

describe('toEngineTimeline', () => {
  test('flattens clips into positioned segments', () => {
    const timeline = toEngineTimeline(
      projectWith(videoAsset('a', 1_000_000), videoAsset('b', 2_000_000))
    )

    expect(timeline.schemaVersion).toBe(2)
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
        volume: 1,
        filter: null,
      },
      {
        clipId: 'clip-b',
        uri: 'file:///media/b.mp4',
        kind: 'video',
        startUs: 1_000_000,
        inUs: 0,
        outUs: 2_000_000,
        sourceDurationUs: 2_000_000,
        volume: 1,
        filter: null,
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

  test('texts are cut at the end of the video', () => {
    const project = {
      ...projectWith(videoAsset('a', 2_000_000)),
      texts: [
        textOverlay('inside', 0, 1_000_000),
        textOverlay('overflowing', 1_500_000, 4_000_000),
        textOverlay('after', 2_500_000, 3_000_000),
      ],
    }

    expect(
      toEngineTimeline(project).texts.map((text) => [text.id, text.endUs])
    ).toEqual([
      ['inside', 1_000_000],
      ['overflowing', 2_000_000],
    ])
  })

  test('audio clips resolve their asset and stop with the video', () => {
    const base = projectWith(videoAsset('a', 2_000_000))
    const song = audioAsset('song', 10_000_000)
    const project = {
      ...base,
      assets: { ...base.assets, song },
      audioClips: [
        {
          id: 'music',
          assetId: 'song',
          startUs: 500_000,
          inUs: 1_000_000,
          outUs: 10_000_000,
          volume: 0.5,
        },
        {
          id: 'late',
          assetId: 'song',
          startUs: 2_000_000,
          inUs: 0,
          outUs: 1_000_000,
          volume: 1,
        },
      ],
    }

    expect(toEngineTimeline(project).audio).toEqual([
      {
        id: 'music',
        uri: 'file:///media/song.m4a',
        startUs: 500_000,
        inUs: 1_000_000,
        outUs: 2_500_000,
        sourceDurationUs: 10_000_000,
        volume: 0.5,
      },
    ])
  })
})
