import { describe, expect, test } from 'bun:test'
import {
  audioClipEndUs,
  CLIP_FRAMING,
  formatTimecode,
  layoutClips,
} from '@trimo/core'
import {
  clipBound,
  clipEdgeNearUs,
  EDGE_SCROLL_PX_PER_SECOND,
  EDGE_SCROLL_ZONE,
  edgePush,
  edgeSnapState,
  edgeScrollPx,
  spanEndUs,
  spanStartUs,
  spanTrack,
  appliedTrimDeltaUs,
  formatTimecodeWorklet,
  HANDLE_WIDTH,
  hitLaneItem,
  hitTrimHandle,
  insideRanges,
  IDLE_SPAN_DRAG,
  IDLE_RANGE_DRAG,
  restingEndUs,
  snapDeltaUs,
  MAX_PICTURE_STRETCH,
  pictureMargin,
  pxToUs,
  rangeEndUs,
  rangeStartUs,
  trimShiftUs,
  usToPx,
} from './geometry'

const defaults = {
  volume: 1,
  filter: null,
  fadeInUs: 0,
  fadeOutUs: 0,
  speed: 1,
  reversed: null,
  ...CLIP_FRAMING,
}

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

  test('a handle is a 48 dp touch target', () => {
    expect(hitTrimHandle(100 - HANDLE_WIDTH / 2 - 24, 100, 300)).toBe('start')
    expect(hitTrimHandle(100 - HANDLE_WIDTH / 2 - 25, 100, 300)).toBeNull()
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
    track: 0,
  }
  const drag = {
    id: 'm',
    mode: 'move' as const,
    deltaUs: 300_000,
    baseStartUs: 1_000_000,
    baseInUs: 500_000,
    baseOutUs: 2_500_000,
    baseTrack: 0,
    track: 0,
  }

  test('a touch on the body moves the clip and near an edge trims it', () => {
    expect(hitLaneItem(200, 100, 300)).toBe('move')
    expect(hitLaneItem(100 - HANDLE_WIDTH / 2, 100, 300)).toBe('start')
    expect(hitLaneItem(300 + HANDLE_WIDTH / 2, 100, 300)).toBe('end')
    expect(hitLaneItem(20, 100, 300)).toBeNull()
  })

  test('moving shifts both edges and trimming only one', () => {
    expect([spanStartUs(music, drag), spanEndUs(music, drag)]).toEqual([
      1_300_000, 3_300_000,
    ])
    const start = { ...drag, mode: 'start' as const }
    expect([spanStartUs(music, start), spanEndUs(music, start)]).toEqual([
      1_300_000, 3_000_000,
    ])
    const end = { ...drag, mode: 'end' as const }
    expect([spanStartUs(music, end), spanEndUs(music, end)]).toEqual([
      1_000_000, 3_300_000,
    ])
  })

  test('a sped clip ends where the project model says it does', () => {
    const lengths = [0.1, 0.3, 0.7, 1, 1.1, 2, 7].map((speed) => {
      const clip = { ...music, speed, fadeInUs: 0, fadeOutUs: 0 }
      return [restingEndUs(clip), audioClipEndUs(clip)]
    })

    lengths.forEach(([drawn, model]) => expect(drawn).toBe(model))
    expect(spanEndUs({ ...music, speed: 2 }, IDLE_SPAN_DRAG)).toBe(2_000_000)
  })

  test('the drag applies only until the clip changes', () => {
    const moved = { ...music, startUs: 1_300_000 }

    expect(spanStartUs(moved, drag)).toBe(1_300_000)
    expect(spanStartUs(music, IDLE_SPAN_DRAG)).toBe(1_000_000)
  })

  test('a move draws the clip on the aimed track until the clip changes', () => {
    const aimed = { ...drag, track: 2 }

    expect(spanTrack(music, aimed)).toBe(2)
    expect(spanTrack({ ...music, track: 1 }, aimed)).toBe(1)
    expect(spanTrack(music, { ...aimed, mode: 'end' })).toBe(0)
  })
})

describe('text lane', () => {
  const title = {
    id: 't',
    text: 'Hello',
    startUs: 1_000_000,
    endUs: 4_000_000,
    x: 0.5,
    y: 0.8,
    size: 0.06,
    color: '#ffffff',
    background: true,
    keyframes: [],
    font: 'system',
    align: 'center' as const,
    stroke: null,
    shadow: false,
    animIn: { kind: 'none' as const, durationUs: 400_000 },
    animOut: { kind: 'none' as const, durationUs: 400_000 },
  }
  const drag = {
    id: 't',
    mode: 'move' as const,
    deltaUs: 500_000,
    baseStartUs: 1_000_000,
    baseEndUs: 4_000_000,
    guideUs: null,
  }

  test('moving shifts both edges and trimming only one', () => {
    expect([rangeStartUs(title, drag), rangeEndUs(title, drag)]).toEqual([
      1_500_000, 4_500_000,
    ])
    const start = { ...drag, mode: 'start' as const }
    expect([rangeStartUs(title, start), rangeEndUs(title, start)]).toEqual([
      1_500_000, 4_000_000,
    ])
    const end = { ...drag, mode: 'end' as const }
    expect([rangeStartUs(title, end), rangeEndUs(title, end)]).toEqual([
      1_000_000, 4_500_000,
    ])
  })

  test('the drag applies only until the text changes', () => {
    expect(rangeStartUs({ ...title, startUs: 1_500_000 }, drag)).toBe(1_500_000)
    expect(rangeStartUs(title, IDLE_RANGE_DRAG)).toBe(1_000_000)
  })
})

describe('snapDeltaUs', () => {
  const markers = [1_000_000, 5_000_000]

  test('moving snaps the nearer edge to a marker', () => {
    expect(
      snapDeltaUs(-1_950_000, 'move', 3_000_000, 4_000_000, markers, 100_000)
    ).toBe(-2_000_000)
    expect(
      snapDeltaUs(940_000, 'move', 3_000_000, 4_000_000, markers, 100_000)
    ).toBe(1_000_000)
  })

  test('trimming snaps only the dragged edge', () => {
    expect(
      snapDeltaUs(940_000, 'start', 3_000_000, 4_000_000, markers, 100_000)
    ).toBe(940_000)
    expect(
      snapDeltaUs(940_000, 'end', 3_000_000, 4_000_000, markers, 100_000)
    ).toBe(1_000_000)
  })

  test('markers out of reach leave the delta alone', () => {
    expect(
      snapDeltaUs(500_000, 'move', 3_000_000, 4_000_000, markers, 100_000)
    ).toBe(500_000)
    expect(
      snapDeltaUs(500_000, 'move', 3_000_000, 4_000_000, [], 100_000)
    ).toBe(500_000)
  })
})

describe('clipEdgeNearUs', () => {
  const edges = [
    { startUs: 0, endUs: 2_000_000 },
    { startUs: 2_000_000, endUs: 5_000_000 },
  ]

  test('snaps to the nearest clip edge within the threshold', () => {
    expect(clipEdgeNearUs(1_950_000, edges, 100_000)).toBe(2_000_000)
    expect(clipEdgeNearUs(4_920_000, edges, 100_000)).toBe(5_000_000)
    expect(clipEdgeNearUs(30_000, edges, 100_000)).toBe(0)
  })

  test('matches an ordered scan across overlaps, ties and both ends', () => {
    const track = Array.from({ length: 50 }, (_, i) => ({
      startUs: i * 1000,
      endUs: (i + 1) * 1000 + (i % 3) * 100,
    }))
    const points = track.flatMap((clip) => [clip.startUs, clip.endUs])
    for (let time = -1000; time <= 52000; time += 25) {
      const expected = points.reduce((nearest, point) =>
        Math.abs(time - point) < Math.abs(time - nearest) ? point : nearest
      )
      expect(clipEdgeNearUs(time, track, 500)).toBe(
        Math.abs(time - expected) <= 500 ? expected : null
      )
    }
  })

  test('leaves times away from every edge alone', () => {
    expect(clipEdgeNearUs(3_000_000, edges, 100_000)).toBeNull()
    expect(clipEdgeNearUs(1_000_000, [], 100_000)).toBeNull()
  })
})

describe('edge auto-scroll', () => {
  const width = 400

  test('a finger away from both edges does not scroll', () => {
    expect(edgePush(EDGE_SCROLL_ZONE, width)).toBe(0)
    expect(edgePush(width / 2, width)).toBe(0)
    expect(edgePush(width - EDGE_SCROLL_ZONE, width)).toBe(0)
    expect(edgeScrollPx(width / 2, width, 16)).toBe(0)
  })

  test('the push grows as the finger nears an edge', () => {
    expect(edgePush(EDGE_SCROLL_ZONE / 2, width)).toBe(-0.5)
    expect(edgePush(width - EDGE_SCROLL_ZONE / 2, width)).toBe(0.5)
    expect(edgePush(width - 10, width)).toBeGreaterThan(
      edgePush(width - 30, width)
    )
    expect(edgePush(10, width)).toBeLessThan(edgePush(30, width))
  })

  test('a finger at or past an edge scrolls at full speed', () => {
    expect(edgePush(0, width)).toBe(-1)
    expect(edgePush(-20, width)).toBe(-1)
    expect(edgePush(width, width)).toBe(1)
    expect(edgePush(width + 20, width)).toBe(1)
  })

  test('the step follows the time since the last frame', () => {
    expect(edgeScrollPx(width, width, 10)).toBeCloseTo(
      EDGE_SCROLL_PX_PER_SECOND / 100
    )
    expect(edgeScrollPx(0, width, 10)).toBeCloseTo(
      -EDGE_SCROLL_PX_PER_SECOND / 100
    )
    expect(edgeScrollPx(width, width, 20)).toBeCloseTo(
      edgeScrollPx(width, width, 10) * 2
    )
    expect(edgeScrollPx(width, width, 0)).toBe(0)
  })

  test('a stalled frame does not make the timeline jump', () => {
    expect(edgeScrollPx(width, width, 500)).toBe(edgeScrollPx(width, width, 32))
  })
})

describe('playhead ranges', () => {
  const ranges = [100, 900, 1_100, 1_900]

  test('the playhead is inside when it sits in any range, edges included', () => {
    expect(insideRanges(ranges, 100)).toBe(true)
    expect(insideRanges(ranges, 1_500)).toBe(true)
    expect(insideRanges(ranges, 1_900)).toBe(true)
  })

  test('between ranges, past them or without ranges it is outside', () => {
    expect(insideRanges(ranges, 1_000)).toBe(false)
    expect(insideRanges(ranges, 2_000)).toBe(false)
    expect(insideRanges([], 0)).toBe(false)
  })

  test('a range too short to split never matches', () => {
    expect(insideRanges([500, 400], 450)).toBe(false)
  })
})

test('visible bounds include both sides of overlaps and cuts', () => {
  const placed = Array.from({ length: 1000 }, (_, index) => ({
    startUs: index * 1000,
    endUs: (index + 1) * 1000 + (index % 2) * 300,
  }))
  for (const left of [-3000, 0, 999, 1000, 2000, 2299, 2300, 350123, 1002000]) {
    const right = left + 1200
    const first = clipBound(placed, left, 'endUs')
    const limit = clipBound(placed, right, 'startUs')
    expect(placed.slice(first, limit)).toEqual(
      placed.filter((clip) => clip.endUs >= left && clip.startUs < right)
    )
  }
  expect(clipBound([], 0, 'startUs')).toBe(0)
})

test('the recorded timeline covers the viewport until the next recenter or zoom redraw', () => {
  for (const width of [0, 359, 412.5, 1024]) {
    const dragMargin = pictureMargin(width, false)
    expect(dragMargin).toBeGreaterThanOrEqual(width / 2)
    expect(dragMargin).toBeLessThan(width / 2 + 1)
    const zoomMargin = pictureMargin(width, true)
    expect(
      (width + 2 * zoomMargin) / MAX_PICTURE_STRETCH
    ).toBeGreaterThanOrEqual(width)
    expect(zoomMargin).toBeLessThanOrEqual(dragMargin)
  }
})

describe('edgeSnapState', () => {
  test('leaves the starting cut immediately and snaps back after leaving its range', () => {
    const start = edgeSnapState(0, 0)
    expect(edgeSnapState(start, 0)).toBe(0)
    const away = edgeSnapState(start, null)
    expect(away).toBe('free')
    expect(edgeSnapState(away, 0)).toBe('snapped')
  })

  test('only exempts the exact starting edge, including between close cuts', () => {
    const start = edgeSnapState(1_000_000, 1_000_000)
    expect(edgeSnapState(start, 1_000_000)).toBe(1_000_000)
    expect(edgeSnapState(start, 1_020_000)).toBe('snapped')
    expect(edgeSnapState(999_999, 1_000_000)).toBe('snapped')
    expect(edgeSnapState('snapped', 1_000_000)).toBe('snapped')
  })
})
