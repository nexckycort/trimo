import { describe, expect, test } from 'bun:test'
import {
  audioRows,
  laneLayout,
  laneRowTop,
  MAX_AUDIO_ROWS,
  MAX_OVERLAY_ROWS,
  MAX_TEXT_ROWS,
  overlayRows,
  rowCount,
  textRows,
} from './lane-rows.ts'
import { DEFAULT_TRANSFORM } from './overlays.ts'
import type { AudioClip, Overlay } from './project.ts'

const span = (startS: number, endS: number) => ({
  startUs: startS * 1_000_000,
  endUs: endS * 1_000_000,
})

const overlay = (startS: number, endS: number): Overlay => ({
  id: `o${startS}`,
  assetId: 'a',
  startUs: startS * 1_000_000,
  inUs: 0,
  outUs: (endS - startS) * 1_000_000,
  transform: DEFAULT_TRANSFORM,
  keyframes: [],
  volume: 1,
})

const audio = (startS: number, endS: number): AudioClip => ({
  id: `a${startS}-${endS}`,
  assetId: 'a',
  startUs: startS * 1_000_000,
  inUs: 0,
  outUs: (endS - startS) * 1_000_000,
  volume: 1,
  fadeInUs: 0,
  fadeOutUs: 0,
})

const metrics = {
  overlayTop: 100,
  overlayHeight: 30,
  audioHeight: 20,
  filterHeight: 10,
  textHeight: 16,
  laneGap: 6,
  rowGap: 4,
  bottomPadding: 12,
}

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
    expect(rowCount(rows)).toBe(MAX_TEXT_ROWS)
  })

  test('counts one row when there are no texts', () => {
    expect(rowCount(textRows([]))).toBe(1)
  })
})

describe('overlayRows', () => {
  test('keeps overlays that follow each other on one row', () => {
    expect(overlayRows([span(0, 2), span(2, 4), span(5, 6)])).toEqual([0, 0, 0])
  })

  test('puts each overlay that overlaps the ones under it on a lower row', () => {
    expect(overlayRows([span(0, 4), span(1, 3), span(2, 5)])).toEqual([0, 1, 2])
  })

  test('orders overlapping overlays by how they stack in the picture', () => {
    expect(overlayRows([span(0, 4), span(2, 6), span(5, 8)])).toEqual([0, 1, 2])
    expect(overlayRows([span(3, 5), span(0, 2), span(1, 4)])).toEqual([0, 0, 1])
  })

  test('stacks overlaps past the last row on the last row', () => {
    const rows = overlayRows(Array.from({ length: 6 }, () => span(0, 3)))
    expect(rows).toEqual([0, 1, 2, 3, 3, 3])
    expect(rowCount(rows)).toBe(MAX_OVERLAY_ROWS)
  })
})

describe('audioRows', () => {
  test('clips that follow each other share the first row', () => {
    expect(audioRows([span(0, 5), span(5, 9)])).toEqual([0, 0])
  })

  test('a voice-over recorded over extracted audio gets its own row', () => {
    expect(audioRows([span(0, 5), span(0, 13)])).toEqual([0, 1])
  })

  test('never uses more rows than the lane allows', () => {
    const rows = audioRows([span(0, 9), span(0, 8), span(0, 7), span(0, 6)])
    expect(rowCount(rows)).toBe(MAX_AUDIO_ROWS)
  })
})

describe('laneLayout', () => {
  const single = laneLayout(
    { overlays: [overlay(0, 2)], texts: [span(0, 2)], audioClips: [] },
    metrics
  )

  test('stacks the lanes below the overlays with a gap between them', () => {
    expect(single.audioTop).toBe(136)
    expect(single.filterTop).toBe(162)
    expect(single.textTop).toBe(178)
    expect(single.height).toBe(206)
  })

  test('every extra row pushes the lanes below it down by one row', () => {
    const stacked = laneLayout(
      {
        overlays: [overlay(0, 4), overlay(1, 3)],
        texts: [span(0, 2)],
        audioClips: [audio(0, 5), audio(0, 13)],
      },
      metrics
    )
    expect(stacked.audioTop - single.audioTop).toBe(laneRowTop(0, 30, 1, 4))
    expect(stacked.filterTop - single.filterTop).toBe(
      laneRowTop(0, 30, 1, 4) + laneRowTop(0, 20, 1, 4)
    )
    expect(stacked.audioRows).toEqual([0, 1])
  })
})
