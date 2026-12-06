import { describe, expect, test } from 'bun:test'
import { parseSubtitles } from './subtitle-file'

describe('parseSubtitles', () => {
  test('reads SubRip cues with numbers and comma decimals', () => {
    const srt =
      '﻿1\r\n00:00:01,000 --> 00:00:02,500\r\nHola\r\n\r\n2\r\n00:00:03,250 --> 00:00:05,000\r\n<i>dos</i>\r\nlíneas\r\n'
    expect(parseSubtitles(srt)).toEqual([
      { text: 'Hola', startUs: 1_000_000, endUs: 2_500_000 },
      { text: 'dos\nlíneas', startUs: 3_250_000, endUs: 5_000_000 },
    ])
  })

  test('reads WebVTT with short times, settings, ids and notes', () => {
    const vtt = [
      'WEBVTT - demo',
      '',
      'NOTE skipped',
      '',
      'STYLE',
      '::cue { color: red }',
      '',
      'intro',
      '00:01.000 --> 00:02.000 align:start line:90%',
      '<v Ana>Hello <c.loud>there</c></v>',
      '',
      '01:00:00.000 --> 01:00:01.500',
      'Tom &amp; Jerry',
    ].join('\n')
    expect(parseSubtitles(vtt)).toEqual([
      { text: 'Hello there', startUs: 1_000_000, endUs: 2_000_000 },
      { text: 'Tom & Jerry', startUs: 3_600_000_000, endUs: 3_601_500_000 },
    ])
  })

  test('sorts cues and drops empty or backwards ones', () => {
    const srt = [
      '00:00:04,000 --> 00:00:05,000',
      'later',
      '',
      '00:00:03,000 --> 00:00:02,000',
      'backwards',
      '',
      '00:00:01,000 --> 00:00:02,000',
      '{\\an8}',
      '',
      '00:00:00,500 --> 00:00:01,000',
      'first',
    ].join('\n')
    expect(parseSubtitles(srt).map((cue) => cue.text)).toEqual([
      'first',
      'later',
    ])
  })

  test('returns nothing for a file without cues', () => {
    expect(parseSubtitles('just some text\nno timings')).toEqual([])
  })
})
