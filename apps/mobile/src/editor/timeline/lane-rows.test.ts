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
import { rowAt, rowTop, timelineLayout } from './lane-rows'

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

const audio = (startS: number, endS: number, track: number): AudioClip => ({
  id: `a${startS}-${endS}`,
  assetId: 'a',
  startUs: startS * 1_000_000,
  inUs: 0,
  outUs: (endS - startS) * 1_000_000,
  volume: 1,
  fadeInUs: 0,
  fadeOutUs: 0,
  track,
})

const layoutOf = (
  overlays: Overlay[],
  texts: ReturnType<typeof span>[],
  audioClips: AudioClip[] = []
) => timelineLayout({ overlays, texts, audioClips })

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

describe('timelineLayout', () => {
  const single = layoutOf([overlay(0, 2)], [span(0, 2)])

  test('keeps the rows and lane tops the timeline had before core packed them', () => {
    expect(
      layoutOf(
        [overlay(0, 4), overlay(1, 3), overlay(2, 5)],
        [span(0, 4), span(1, 3)],
        [audio(0, 5, 0), audio(0, 13, 1)]
      )
    ).toEqual({
      overlayRows: [0, 1, 2],
      textRows: [0, 1],
      audioRows: [0, 1],
      audioTop: 190,
      filterTop: 256,
      textTop: 286,
      height: 350,
    })
  })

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

  test('a second audio track pushes the filter and text lanes down', () => {
    const stacked = layoutOf(
      [overlay(0, 2)],
      [span(0, 2)],
      [audio(0, 5, 0), audio(0, 13, 1)]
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
