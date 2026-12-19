import { describe, expect, test } from 'bun:test'
import { timedTranscript } from '@trimo/core'
import {
  fillerLanguage,
  integerSegments,
  seconds,
  wordRows,
} from './transcript-words'

const source = {
  projectId: 'p',
  clipId: 'c',
  uri: 'file:///a.mp4',
  inUs: 0,
  outUs: 10_000_000,
  offsetUs: 0,
}

describe('integerSegments', () => {
  test('rounds fractional iOS timings so the words stay timed', () => {
    const segments = integerSegments([
      {
        text: 'hello world',
        startUs: 100_000.4,
        endUs: 900_000.6,
        words: [
          { text: 'hello', startUs: 100_000.4, endUs: 400_000.5 },
          { text: 'world', startUs: 500_000.2, endUs: 900_000.6 },
        ],
      },
    ])
    expect(segments[0]!.startUs).toBe(100_000)
    expect(segments[0]!.endUs).toBe(900_001)
    expect(segments[0]!.words.map((word) => word.endUs)).toEqual([
      400_001, 900_001,
    ])
    const words = timedTranscript(segments, source)
    expect(words.map((word) => word.timed)).toEqual([true, true])
  })

  test('drops a fractional word from timedTranscript without rounding', () => {
    const words = timedTranscript(
      [
        {
          text: 'hello',
          startUs: 100.5,
          endUs: 200.5,
          words: [{ text: 'hello', startUs: 100.5, endUs: 200.5 }],
        },
      ],
      source
    )
    expect(words).toEqual([])
  })

  test('keeps a word without a reliable end untimed', () => {
    const words = timedTranscript(
      integerSegments([
        {
          text: 'ok',
          startUs: 1_000_000,
          endUs: 1_000_000,
          words: [{ text: 'ok', startUs: 1_000_000, endUs: 1_000_000 }],
        },
      ]),
      source
    )
    expect(words.map((word) => word.timed)).toEqual([false])
  })
})

describe('fillerLanguage', () => {
  test('keeps the language of a locale tag', () => {
    expect(fillerLanguage('es-MX')).toBe('es')
    expect(fillerLanguage('en_US')).toBe('en')
    expect(fillerLanguage('EN')).toBe('en')
  })
})

describe('wordRows', () => {
  test('groups indices into rows of twelve', () => {
    const rows = wordRows(26)
    expect(rows.map((row) => row.length)).toEqual([12, 12, 2])
    expect(rows[2]).toEqual([24, 25])
  })

  test('returns no rows without words', () => {
    expect(wordRows(0)).toEqual([])
  })

  test('honors a custom row size', () => {
    expect(wordRows(5, 2)).toEqual([[0, 1], [2, 3], [4]])
  })
})

describe('seconds', () => {
  test('formats microseconds with two decimals', () => {
    expect(seconds(1_234_567)).toBe('1.23')
  })
})
