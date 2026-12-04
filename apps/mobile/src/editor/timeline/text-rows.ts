import { TEXT_HEIGHT, TEXT_TOP } from './geometry'

type Span = { startUs: number; endUs: number }

export const MAX_TEXT_ROWS = 3
const TEXT_ROW_GAP = 4
const BOTTOM_PADDING = 12

export const textRows = (texts: readonly Span[]) => {
  const ends: number[] = []
  const rows = texts.map(() => 0)
  texts
    .map((_, index) => index)
    .sort((a, b) => texts[a]!.startUs - texts[b]!.startUs || a - b)
    .forEach((index) => {
      const text = texts[index]!
      const free = ends.findIndex((endUs) => endUs <= text.startUs)
      const row =
        free >= 0
          ? free
          : ends.length < MAX_TEXT_ROWS
            ? ends.length
            : ends.indexOf(Math.min(...ends))
      ends[row] = Math.max(ends[row] ?? 0, text.endUs)
      rows[index] = row
    })
  return rows
}

export const textRowCount = (rows: readonly number[]) =>
  rows.reduce((count, row) => Math.max(count, row + 1), 1)

export const textRowTop = (row: number) => {
  'worklet'
  return TEXT_TOP + row * (TEXT_HEIGHT + TEXT_ROW_GAP)
}

export const textRowAt = (y: number) => {
  'worklet'
  return Math.max(
    0,
    Math.floor((y - TEXT_TOP + TEXT_ROW_GAP / 2) / (TEXT_HEIGHT + TEXT_ROW_GAP))
  )
}

export const timelineHeight = (rowCount: number) =>
  textRowTop(rowCount - 1) + TEXT_HEIGHT + BOTTOM_PADDING
