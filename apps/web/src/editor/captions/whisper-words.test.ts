import { describe, expect, test } from 'bun:test'
import {
  addCaptions,
  CAPTION_LAYOUTS,
  createProject,
  insertClips,
  timedTranscript,
} from '@trimo/core'
import { video } from '../timeline/fixtures.test-support'
import { toCaptionSegment, whisperChunkCount } from './whisper-words'

const source = { inUs: 2_000_000, outUs: 12_000_000, offsetUs: 5_000_000 }

describe('toCaptionSegment', () => {
  test('moves word times from the clip audio onto the timeline', () => {
    expect(
      toCaptionSegment(
        [
          { text: ' Hola', timestamp: [0, 0.42] },
          { text: ' mundo.', timestamp: [0.5, 1.1] },
        ],
        source
      )
    ).toEqual({
      text: 'Hola mundo.',
      startUs: 5_000_000,
      endUs: 6_100_000,
      words: [
        { text: 'Hola', startUs: 5_000_000, endUs: 5_420_000 },
        { text: 'mundo.', startUs: 5_500_000, endUs: 6_100_000 },
      ],
    })
  })

  test('closes an open word at the next one or the clip end', () => {
    const segment = toCaptionSegment(
      [
        { text: ' a', timestamp: [1, null] },
        { text: ' b', timestamp: [2, null] },
      ],
      source
    )
    expect(segment?.words).toEqual([
      {
        text: 'a',
        startUs: 6_000_000,
        endUs: 7_000_000,
        exactEndUs: 6_000_000,
      },
      {
        text: 'b',
        startUs: 7_000_000,
        endUs: 15_000_000,
        exactEndUs: 7_000_000,
      },
    ])
  })

  test('drops blank words and words past the clip', () => {
    expect(
      toCaptionSegment(
        [
          { text: '  ', timestamp: [0, 1] },
          { text: ' late', timestamp: [10, 11] },
        ],
        source
      )
    ).toBeNull()
  })

  test('feeds core captions with word timings', () => {
    const project = insertClips(
      createProject({ id: 'p', name: 'p', now: 0 }),
      [{ clipId: 'c', asset: video('v', 20_000_000) }],
      0
    )
    const segment = toCaptionSegment(
      [
        { text: ' One', timestamp: [0, 0.4] },
        { text: ' two', timestamp: [0.4, 0.8] },
        { text: ' three', timestamp: [0.8, 1.2] },
        { text: ' four', timestamp: [1.2, 1.6] },
      ],
      { inUs: 0, outUs: 20_000_000, offsetUs: 0 }
    )
    const captioned = addCaptions(
      project,
      segment ? [segment] : [],
      'classic',
      (index) => `cap-${index}`,
      CAPTION_LAYOUTS.singleLine
    )
    expect(captioned.texts.map((text) => text.text)).toEqual([
      'One two three',
      'four',
    ])
  })
})

describe('whisperChunkCount', () => {
  test('matches the pipeline windows', () => {
    expect(whisperChunkCount(16_000 * 10, 16_000, 30, 5)).toBe(1)
    expect(whisperChunkCount(16_000 * 30, 16_000, 30, 5)).toBe(1)
    expect(whisperChunkCount(16_000 * 31, 16_000, 30, 5)).toBe(2)
    expect(whisperChunkCount(16_000 * 70, 16_000, 30, 5)).toBe(3)
  })
})

test('destructive transcript editing does not extrapolate an unknown word end', () => {
  const chunks = [
    { text: 'Hi', timestamp: [0, 0.25] },
    { text: 'again', timestamp: [0.5, null] },
  ] as const
  const windowSource = {
    projectId: 'p',
    clipId: 'c',
    uri: 'media/v.mp4',
    offsetUs: 1_000_000,
    inUs: 0,
    outUs: 4_000_000,
  }
  const segment = toCaptionSegment(chunks, windowSource)
  expect(segment?.words.map((word) => word.endUs)).toEqual([
    1_250_000, 5_000_000,
  ])
  expect(timedTranscript(segment ? [segment] : [], windowSource)).toEqual([
    { text: 'Hi', startUs: 1_000_000, endUs: 1_250_000, timed: true },
    { text: 'again', startUs: 1_500_000, endUs: 1_500_000, timed: false },
  ])
})
