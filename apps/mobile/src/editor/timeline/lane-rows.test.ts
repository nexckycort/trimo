import { describe, expect, test } from 'bun:test'
import { type AudioClip, DEFAULT_TRANSFORM, type Overlay } from '@trimo/core'
import {
  AUDIO_HEIGHT,
  laneAt,
  OVERLAY_HEIGHT,
  OVERLAY_TOP,
  TEXT_HEIGHT,
  TRACK_TOP,
} from './geometry'
import {
  audioRows,
  MAX_AUDIO_ROWS,
  MAX_OVERLAY_ROWS,
  MAX_TEXT_ROWS,
  overlayRows,
  rowAt,
  rowCount,
  rowTop,
  textRows,
  timelineLayout,
} from './lane-rows'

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

const layoutOf = (
  overlays: Overlay[],
  texts: ReturnType<typeof span>[],
  audioClips: AudioClip[] = []
) => timelineLayout({ overlays, texts, audioClips })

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

const middle = (row: number) =>
  rowTop(OVERLAY_TOP, OVERLAY_HEIGHT, row) + OVERLAY_HEIGHT / 2

describe('row geometry', () => {
  test('maps a row to its top and back', () => {
    expect(rowTop(OVERLAY_TOP, OVERLAY_HEIGHT, 0)).toBe(OVERLAY_TOP)
    expect(rowAt(middle(0), OVERLAY_TOP, OVERLAY_HEIGHT)).toBe(0)
    expect(rowAt(middle(1), OVERLAY_TOP, OVERLAY_HEIGHT)).toBe(1)
    expect(rowAt(middle(2), OVERLAY_TOP, OVERLAY_HEIGHT)).toBe(2)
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

describe('timelineLayout', () => {
  const single = layoutOf([overlay(0, 2)], [span(0, 2)])

  test('touches land in the lanes from top to bottom', () => {
    expect(laneAt(TRACK_TOP, single)).toBe('track')
    expect(laneAt(OVERLAY_TOP, single)).toBe('overlay')
    expect(laneAt(single.audioTop, single)).toBe('audio')
    expect(laneAt(single.filterTop, single)).toBe('filter')
    expect(laneAt(single.textTop, single)).toBe('text')
  })

  test('extra overlay rows push the lanes below them down', () => {
    const stacked = layoutOf([overlay(0, 4), overlay(1, 3)], [span(0, 2)])
    const rowStep = rowTop(0, OVERLAY_HEIGHT, 1)
    expect(stacked.audioTop - single.audioTop).toBe(rowStep)
    expect(stacked.textTop - single.textTop).toBe(rowStep)
    expect(stacked.height - single.height).toBe(rowStep)
    const secondRow = rowTop(OVERLAY_TOP, OVERLAY_HEIGHT, 1)
    expect(laneAt(secondRow, stacked)).toBe('overlay')
    expect(laneAt(secondRow, single)).toBe('audio')
  })

  test('extra text rows grow the timeline by one row each', () => {
    const stacked = layoutOf([overlay(0, 2)], [span(0, 4), span(1, 3)])
    expect(stacked.height - single.height).toBe(rowTop(0, TEXT_HEIGHT, 1))
    expect(laneAt(rowTop(stacked.textTop, TEXT_HEIGHT, 1), stacked)).toBe(
      'text'
    )
  })

  test('overlapping audio clips push the filter and text lanes down', () => {
    const stacked = layoutOf(
      [overlay(0, 2)],
      [span(0, 2)],
      [audio(0, 5), audio(0, 13)]
    )
    const rowStep = rowTop(0, AUDIO_HEIGHT, 1)
    expect(stacked.audioRows).toEqual([0, 1])
    expect(stacked.audioTop).toBe(single.audioTop)
    expect(stacked.filterTop - single.filterTop).toBe(rowStep)
    expect(stacked.height - single.height).toBe(rowStep)
    expect(laneAt(rowTop(stacked.audioTop, AUDIO_HEIGHT, 1), stacked)).toBe(
      'audio'
    )
    expect(
      rowAt(
        rowTop(stacked.audioTop, AUDIO_HEIGHT, 1),
        stacked.audioTop,
        AUDIO_HEIGHT
      )
    ).toBe(1)
  })
})
