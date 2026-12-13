import { describe, expect, test } from 'bun:test'
import { MAX_SUBTITLE_BYTES, parseSubtitles } from './subtitle-file.ts'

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

  test('returns nothing for empty, blank or binary input', () => {
    expect(parseSubtitles('')).toEqual([])
    expect(parseSubtitles(' \r\n\r\n ')).toEqual([])
    expect(parseSubtitles('\u0000\u0001\ufffd-->\u0002')).toEqual([])
    expect(parseSubtitles('WEBVTT')).toEqual([])
  })

  test('skips a cue with a broken timing line and keeps the rest', () => {
    const srt = [
      '1',
      '00:00:01,000 -> 00:00:02,000',
      'one arrow',
      '',
      '2',
      '00:00:03,000 --> ',
      'no end',
      '',
      '3',
      '00:00:05,000 --> 00:00:06,000',
      'kept',
    ].join('\n')
    expect(parseSubtitles(srt)).toEqual([
      { text: 'kept', startUs: 5_000_000, endUs: 6_000_000 },
    ])
  })

  test('ignores WebVTT metadata and rejects broken and zero-length timings', () => {
    const vtt = [
      'WEBVTT',
      '',
      'NOTE ignored',
      '00:00.000 --> 00:01.000',
      'not a caption',
      '   ',
      '00:00.000 --> 00:01.000',
      '&amp;lt; stays literal',
      '',
      '00:00.500 --> 00:02.000',
      'overlap',
      '',
      '00:01.000 --> 00:01.000',
      'instant',
      '',
      '00:01.000 --> 00:60.000',
      'invalid seconds',
      '',
      '00:01.000 --> 00:02.0000',
      'invalid precision',
      '',
      '9999999999999999999:00:01.000 --> 9999999999999999999:00:02.000',
      'overflow',
    ].join('\n')
    expect(parseSubtitles(vtt)).toEqual([
      { text: '&lt; stays literal', startUs: 0, endUs: 1_000_000 },
      { text: 'overlap', startUs: 500_000, endUs: 2_000_000 },
    ])
  })

  test('rejects oversized subtitle files instead of partially importing them', () => {
    const cue = '00:01.000 --> 00:02.000\nCue\n\n'
    expect(parseSubtitles(cue + 'x'.repeat(MAX_SUBTITLE_BYTES))).toEqual([])
    expect(parseSubtitles(cue.repeat(5001))).toEqual([])
  })
})
