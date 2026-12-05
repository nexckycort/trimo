import { type Overlay, overlayEndUs } from '@trimo/core'
import {
  AUDIO_HEIGHT,
  FILTER_HEIGHT,
  LANE_GAP,
  OVERLAY_HEIGHT,
  OVERLAY_TOP,
  TEXT_HEIGHT,
  type TimelineLayout,
} from './geometry'

type Span = { startUs: number; endUs: number }

export const MAX_TEXT_ROWS = 3
export const MAX_OVERLAY_ROWS = 4
const ROW_GAP = 4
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

export const overlayRows = (overlays: readonly Span[]) => {
  const rows: number[] = []
  overlays.forEach((overlay, index) => {
    const below = overlays
      .slice(0, index)
      .reduce(
        (deepest, other, otherIndex) =>
          other.startUs < overlay.endUs && overlay.startUs < other.endUs
            ? Math.max(deepest, rows[otherIndex]!)
            : deepest,
        -1
      )
    rows.push(Math.min(below + 1, MAX_OVERLAY_ROWS - 1))
  })
  return rows
}

export const rowCount = (rows: readonly number[]) =>
  rows.reduce((count, row) => Math.max(count, row + 1), 1)

export const rowTop = (laneTop: number, rowHeight: number, row: number) => {
  'worklet'
  return laneTop + row * (rowHeight + ROW_GAP)
}

export const rowAt = (y: number, laneTop: number, rowHeight: number) => {
  'worklet'
  return Math.max(
    0,
    Math.floor((y - laneTop + ROW_GAP / 2) / (rowHeight + ROW_GAP))
  )
}

const rowsBottom = (laneTop: number, rowHeight: number, rows: number[]) =>
  rowTop(laneTop, rowHeight, rowCount(rows) - 1) + rowHeight

export const timelineLayout = (project: {
  overlays: readonly Overlay[]
  texts: readonly Span[]
}): TimelineLayout => {
  const overlays = overlayRows(
    project.overlays.map((overlay) => ({
      startUs: overlay.startUs,
      endUs: overlayEndUs(overlay),
    }))
  )
  const texts = textRows(project.texts)
  const audioTop = rowsBottom(OVERLAY_TOP, OVERLAY_HEIGHT, overlays) + LANE_GAP
  const filterTop = audioTop + AUDIO_HEIGHT + LANE_GAP
  const textTop = filterTop + FILTER_HEIGHT + LANE_GAP
  return {
    overlayRows: overlays,
    textRows: texts,
    audioTop,
    filterTop,
    textTop,
    height: rowsBottom(textTop, TEXT_HEIGHT, texts) + BOTTOM_PADDING,
  }
}
