import { describe, expect, test } from 'bun:test'
import { formatTimecode, layoutClips } from '@trimo/core'
import {
  AUDIO_TOP,
  audioEndUs,
  audioStartUs,
  appliedTrimDeltaUs,
  formatTimecodeWorklet,
  HANDLE_WIDTH,
  hitAudioClip,
  hitTrimHandle,
  IDLE_AUDIO_DRAG,
  isInAudioLane,
  pxToUs,
  TRACK_TOP,
  trimShiftUs,
  usToPx,
} from './geometry'

const defaults = { volume: 1, filter: null }

const clips = layoutClips([
  { id: 'a', assetId: 'a', inUs: 0, outUs: 2_000_000, ...defaults },
  { id: 'b', assetId: 'b', inUs: 500_000, outUs: 3_000_000, ...defaults },
  { id: 'c', assetId: 'c', inUs: 0, outUs: 1_000_000, ...defaults },
])

describe('timeline geometry', () => {
  test('px and µs convert back and forth', () => {
    expect(pxToUs(usToPx(2_500_000, 60), 60)).toBeCloseTo(2_500_000)
  })

  test('the worklet timecode matches the core one', () => {
    ;[0, 999_999, 61_000_000, 3_599_000_000].forEach((us) =>
      expect(formatTimecodeWorklet(us)).toBe(formatTimecode(us))
    )
  })
})

describe('trim handles', () => {
  test('a touch near either edge grabs that handle', () => {
    expect(hitTrimHandle(100 - HANDLE_WIDTH / 2, 100, 300)).toBe('start')
    expect(hitTrimHandle(104, 100, 300)).toBe('start')
    expect(hitTrimHandle(300 + HANDLE_WIDTH, 100, 300)).toBe('end')
  })

  test('a touch inside the clip grabs nothing', () => {
    expect(hitTrimHandle(200, 100, 300)).toBeNull()
    expect(hitTrimHandle(40, 100, 300)).toBeNull()
  })

  test('on a short clip the nearer handle wins', () => {
    expect(hitTrimHandle(100, 100, 120)).toBe('start')
    expect(hitTrimHandle(120, 100, 120)).toBe('end')
  })
})

describe('live trim', () => {
  test('trimming the end moves every later clip with it', () => {
    const trim = { index: 1, edge: 'end' as const, deltaUs: -500_000 }

    expect(trimShiftUs(trim, 0, 'end')).toBe(0)
    expect(trimShiftUs(trim, 1, 'start')).toBe(0)
    expect(trimShiftUs(trim, 1, 'end')).toBe(-500_000)
    expect(trimShiftUs(trim, 2, 'start')).toBe(-500_000)
  })

  test('trimming the start pins later clips and moves earlier ones', () => {
    const trim = { index: 1, edge: 'start' as const, deltaUs: 500_000 }

    expect(trimShiftUs(trim, 0, 'start')).toBe(500_000)
    expect(trimShiftUs(trim, 1, 'start')).toBe(500_000)
    expect(trimShiftUs(trim, 1, 'end')).toBe(0)
    expect(trimShiftUs(trim, 2, 'start')).toBe(0)
  })

  test('the delta applies only until the trimmed clip changes', () => {
    const grab = {
      clipId: 'b',
      index: 1,
      edge: 'start' as const,
      baseUs: 500_000,
    }

    expect(appliedTrimDeltaUs(grab, clips, 300_000)).toBe(300_000)
    expect(appliedTrimDeltaUs({ ...grab, baseUs: 0 }, clips, 300_000)).toBe(0)
    expect(appliedTrimDeltaUs({ ...grab, clipId: 'c' }, clips, 300_000)).toBe(0)
  })
})

describe('audio lane', () => {
  const music = {
    id: 'm',
    assetId: 'song',
    startUs: 1_000_000,
    inUs: 500_000,
    outUs: 2_500_000,
    volume: 1,
  }
  const drag = {
    clipId: 'm',
    mode: 'move' as const,
    deltaUs: 300_000,
    baseStartUs: 1_000_000,
    baseInUs: 500_000,
    baseOutUs: 2_500_000,
  }

  test('touches below the main track land in the audio lane', () => {
    expect(isInAudioLane(AUDIO_TOP)).toBe(true)
    expect(isInAudioLane(TRACK_TOP)).toBe(false)
  })

  test('a touch on the body moves the clip and near an edge trims it', () => {
    expect(hitAudioClip(200, 100, 300)).toBe('move')
    expect(hitAudioClip(100 - HANDLE_WIDTH / 2, 100, 300)).toBe('start')
    expect(hitAudioClip(300 + HANDLE_WIDTH / 2, 100, 300)).toBe('end')
    expect(hitAudioClip(20, 100, 300)).toBeNull()
  })

  test('moving shifts both edges and trimming only one', () => {
    expect([audioStartUs(music, drag), audioEndUs(music, drag)]).toEqual([
      1_300_000, 3_300_000,
    ])
    const start = { ...drag, mode: 'start' as const }
    expect([audioStartUs(music, start), audioEndUs(music, start)]).toEqual([
      1_300_000, 3_000_000,
    ])
    const end = { ...drag, mode: 'end' as const }
    expect([audioStartUs(music, end), audioEndUs(music, end)]).toEqual([
      1_000_000, 3_300_000,
    ])
  })

  test('the drag applies only until the clip changes', () => {
    const moved = { ...music, startUs: 1_300_000 }

    expect(audioStartUs(moved, drag)).toBe(1_300_000)
    expect(audioStartUs(music, IDLE_AUDIO_DRAG)).toBe(1_000_000)
  })
})
