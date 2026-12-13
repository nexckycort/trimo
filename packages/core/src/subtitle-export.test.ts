import { describe, expect, test } from 'bun:test'
import { addCaptionCues } from './captions.ts'
import {
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { formatSubtitles, subtitleCues } from './subtitle-export.ts'

const captioned = () =>
  addCaptionCues(
    projectWith(videoAsset('a', 20_000_000)),
    [
      { text: 'Hola mundo', startUs: 1_000_000, endUs: 2_500_000 },
      {
        text: 'Tom & Jerry\nsegunda línea',
        startUs: 3_250_000,
        endUs: 5_000_000,
      },
    ],
    'classic',
    (index) => `caption-${index}`
  )

describe('formatSubtitles', () => {
  const cues = [
    { text: 'Hola mundo', startUs: 1_000_000, endUs: 2_500_000 },
    { text: 'a --> b & <i>', startUs: 3_661_001_234, endUs: 3_662_000_000 },
  ]

  test('writes numbered SubRip cues with comma milliseconds', () => {
    expect(formatSubtitles(cues, 'srt')).toBe(
      [
        '1',
        '00:00:01,000 --> 00:00:02,500',
        'Hola mundo',
        '',
        '2',
        '01:01:01,001 --> 01:01:02,000',
        'a --> b & <i>',
        '',
      ].join('\n')
    )
  })

  test('writes WebVTT with a header, dot milliseconds and escaped markup', () => {
    expect(formatSubtitles(cues, 'vtt')).toBe(
      [
        'WEBVTT',
        '',
        '00:00:01.000 --> 00:00:02.500',
        'Hola mundo',
        '',
        '01:01:01.001 --> 01:01:02.000',
        'a --&gt; b &amp; &lt;i>',
        '',
      ].join('\n')
    )
  })

  test('an empty list still gives a valid WebVTT file', () => {
    expect(formatSubtitles([], 'vtt')).toBe('WEBVTT\n')
    expect(formatSubtitles([], 'srt')).toBe('')
  })
})

describe('subtitleCues', () => {
  test('reads the caption overlays in time order', () => {
    expect(subtitleCues(captioned()).map((cue) => cue.text)).toEqual([
      'Hola mundo',
      'Tom & Jerry\nsegunda línea',
    ])
  })

  test('ignores text overlays that are not captions', () => {
    const project = captioned()
    const title = textOverlay('title', 0, 1_000_000)
    expect(
      subtitleCues({ ...project, texts: [...project.texts, title] })
    ).toHaveLength(2)
  })

  test('crops to a range and shifts cues to start at zero', () => {
    expect(
      subtitleCues(captioned(), { startUs: 2_000_000, endUs: 4_000_000 })
    ).toEqual([
      { text: 'Hola mundo', startUs: 0, endUs: 500_000 },
      {
        text: 'Tom & Jerry\nsegunda línea',
        startUs: 1_250_000,
        endUs: 2_000_000,
      },
    ])
  })
})
