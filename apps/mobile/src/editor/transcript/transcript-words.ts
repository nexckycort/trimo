import type { CaptionSegment } from 'trimo-engine'

export const integerSegments = (
  segments: readonly CaptionSegment[]
): CaptionSegment[] =>
  segments.map((segment) => ({
    text: segment.text,
    startUs: Math.round(segment.startUs),
    endUs: Math.round(segment.endUs),
    words: segment.words.map((word) => ({
      text: word.text,
      startUs: Math.round(word.startUs),
      endUs: Math.round(word.endUs),
    })),
  }))

export const fillerLanguage = (locale: string) =>
  locale.split(/[-_]/)[0]!.toLowerCase()

const WORDS_PER_ROW = 12
export const wordRows = (count: number): number[][] =>
  Array.from({ length: Math.ceil(count / WORDS_PER_ROW) }, (_row, row) =>
    Array.from(
      { length: Math.min(WORDS_PER_ROW, count - row * WORDS_PER_ROW) },
      (_, at) => row * WORDS_PER_ROW + at
    )
  )

export const seconds = (us: number) => (us / 1_000_000).toFixed(2)
