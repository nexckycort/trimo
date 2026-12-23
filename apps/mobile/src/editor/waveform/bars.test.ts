import { describe, expect, test } from 'bun:test'
import { IDLE_SPAN_DRAG, type SpanDrag } from '../timeline/geometry'
import { barHeight, barPeaks, sourcePlacement, visibleBars } from './bars'

const clip = {
  id: 'audio',
  startUs: 2_000_000,
  inUs: 1_000_000,
  outUs: 4_000_000,
  track: 0,
}

const dragging = (mode: SpanDrag['mode'], deltaUs: number): SpanDrag => ({
  id: clip.id,
  mode,
  deltaUs,
  baseStartUs: clip.startUs,
  baseInUs: clip.inUs,
  baseOutUs: clip.outUs,
  baseTrack: clip.track,
  track: clip.track,
})

const zeroPx = (drag: SpanDrag) => sourcePlacement(clip, drag, 10, 100).zeroPx

describe('where the source starts on the timeline', () => {
  test('is its in point before the clip', () => {
    expect(zeroPx(IDLE_SPAN_DRAG)).toBe(110)
  })

  test('follows the clip while it is moved', () => {
    expect(zeroPx(dragging('move', 500_000))).toBe(160)
  })

  test('stays put while either end is trimmed, so the sound does not slide', () => {
    expect(zeroPx(dragging('start', 500_000))).toBe(110)
    expect(zeroPx(dragging('end', -500_000))).toBe(110)
  })

  test('is stretched with the speed of the clip', () => {
    expect(
      sourcePlacement({ ...clip, speed: 0.5 }, IDLE_SPAN_DRAG, 10, 100)
    ).toEqual({ zeroPx: 10, pxPerSecond: 200 })
  })
})

describe('which bars are drawn', () => {
  test('only the ones inside both the clip and the view', () => {
    expect(visibleBars(-50, 500, 30, -60)).toEqual({ first: 20, end: 30 })
  })

  test('every bar centre stays inside the clip', () => {
    expect(visibleBars(10, 20, 100, 0)).toEqual({ first: 4, end: 7 })
  })
})

describe('reading peaks for a bar', () => {
  test('zoomed in, several bars share one peak', () => {
    expect(barPeaks(3, 600)).toEqual({ level: 0, perBar: 0.25 })
  })

  test('zoomed out, a coarser level keeps the reads per bar small', () => {
    expect(barPeaks(5, 3)).toEqual({ level: 2, perBar: 3.125 })
  })

  test('never goes past the coarsest level there is', () => {
    expect(barPeaks(2, 3).level).toBe(1)
  })

  test('takes the loudest of the peaks under it', () => {
    const peaks = Uint8Array.of(51, 255, 102, 0)

    expect(barHeight(peaks, 0, 2)).toBe(1)
    expect(barHeight(peaks, 1, 2)).toBe(0.4)
    expect(barHeight(peaks, 3, 0.25)).toBe(0.2)
  })

  test('is flat past the end of the sound', () => {
    expect(barHeight(Uint8Array.of(255), 4, 1)).toBe(0)
  })
})
