import { describe, expect, test } from 'bun:test'
import { TEXT_HEIGHT, TEXT_TOP } from './geometry'
import {
  MAX_TEXT_ROWS,
  textRowAt,
  textRowCount,
  textRows,
  textRowTop,
  timelineHeight,
} from './text-rows'

const span = (startS: number, endS: number) => ({
  startUs: startS * 1_000_000,
  endUs: endS * 1_000_000,
})

describe('textRows', () => {
  test('keeps texts that follow each other on one row', () => {
    expect(textRows([span(0, 2), span(2, 4), span(5, 6)])).toEqual([0, 0, 0])
  })

  test('puts overlapping texts on their own rows', () => {
    expect(textRows([span(0, 4), span(1, 3), span(2, 5)])).toEqual([0, 1, 2])
  })

  test('reuses the first row that is free again', () => {
    expect(textRows([span(3, 5), span(0, 4), span(1, 2)])).toEqual([1, 0, 1])
  })

  test('stacks extra overlaps on the row that frees up first', () => {
    const rows = textRows([span(0, 9), span(0, 5), span(0, 7), span(1, 3)])
    expect(rows).toEqual([0, 1, 2, 1])
    expect(textRowCount(rows)).toBe(MAX_TEXT_ROWS)
  })

  test('counts one row when there are no texts', () => {
    expect(textRowCount(textRows([]))).toBe(1)
  })
})

const middle = (row: number) => textRowTop(row) + TEXT_HEIGHT / 2

describe('text row geometry', () => {
  test('maps a row to its top and back', () => {
    expect(textRowTop(0)).toBe(TEXT_TOP)
    expect(textRowAt(middle(0))).toBe(0)
    expect(textRowAt(middle(1))).toBe(1)
    expect(textRowAt(middle(2))).toBe(2)
  })

  test('grows the timeline by one row height per extra row', () => {
    expect(timelineHeight(2) - timelineHeight(1)).toBe(
      textRowTop(1) - textRowTop(0)
    )
  })
})
