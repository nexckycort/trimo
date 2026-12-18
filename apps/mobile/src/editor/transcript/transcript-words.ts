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

export const wordRows = (count: number, perRow = 12): number[][] =>
  Array.from({ length: Math.ceil(count / perRow) }, (_row, row) =>
    Array.from(
      { length: Math.min(perRow, count - row * perRow) },
      (_, at) => row * perRow + at
    )
  )

export const seconds = (us: number) => (us / 1_000_000).toFixed(2)
