import { overlayEndUs } from './overlays.ts'
import type { AudioClip, Overlay } from './project.ts'

type Span = { startUs: number; endUs: number }
type TextSpan = Span & { block?: string | undefined }

export const MAX_TEXT_ROWS = 3
export const MAX_OVERLAY_ROWS = 4

export type LaneMetrics = {
  overlayTop: number
  overlayHeight: number
  audioHeight: number
  filterHeight: number
  textHeight: number
  laneGap: number
  rowGap: number
  bottomPadding: number
}

export type LaneLayout = {
  overlayRows: readonly number[]
  textRows: readonly number[]
  audioRows: readonly number[]
  audioTop: number
  filterTop: number
  textTop: number
  height: number
}

const packedRows = (spans: readonly Span[], maxRows: number) => {
  const ends: number[] = []
  const rows = spans.map(() => 0)
  spans
    .map((_, index) => index)
    .sort((a, b) => spans[a]!.startUs - spans[b]!.startUs || a - b)
    .forEach((index) => {
      const span = spans[index]!
      const free = ends.findIndex((endUs) => endUs <= span.startUs)
      const row =
        free >= 0
          ? free
          : ends.length < maxRows
            ? ends.length
            : ends.indexOf(Math.min(...ends))
      ends[row] = Math.max(ends[row] ?? 0, span.endUs)
      rows[index] = row
    })
  return rows
}

export const textRows = (texts: readonly TextSpan[]) => {
  const spans = new Map(
    texts.map((text) => [text.block ?? text, text] as const)
  )
  const rows = packedRows([...spans.values()], MAX_TEXT_ROWS)
  const rowOf = new Map(
    [...spans.keys()].map((key, index) => [key, rows[index]])
  )
  return texts.map((text) => rowOf.get(text.block ?? text) ?? 0)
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

export const laneRowTop = (
  laneTop: number,
  rowHeight: number,
  row: number,
  rowGap: number
) => laneTop + row * (rowHeight + rowGap)

export const laneLayout = (
  project: {
    overlays: readonly Overlay[]
    audioClips: readonly AudioClip[]
    texts: readonly TextSpan[]
  },
  metrics: LaneMetrics
): LaneLayout => {
  const rowsBottom = (laneTop: number, rowHeight: number, rows: number[]) =>
    laneRowTop(laneTop, rowHeight, rowCount(rows) - 1, metrics.rowGap) +
    rowHeight
  const overlays = overlayRows(
    project.overlays.map((overlay) => ({
      startUs: overlay.startUs,
      endUs: overlayEndUs(overlay),
    }))
  )
  const texts = textRows(project.texts)
  const audioTop =
    rowsBottom(metrics.overlayTop, metrics.overlayHeight, overlays) +
    metrics.laneGap
  const audio = project.audioClips.map((clip) => clip.track)
  const filterTop =
    rowsBottom(audioTop, metrics.audioHeight, audio) + metrics.laneGap
  const textTop = filterTop + metrics.filterHeight + metrics.laneGap
  return {
    overlayRows: overlays,
    textRows: texts,
    audioRows: audio,
    audioTop,
    filterTop,
    textTop,
    height:
      rowsBottom(textTop, metrics.textHeight, texts) + metrics.bottomPadding,
  }
}
