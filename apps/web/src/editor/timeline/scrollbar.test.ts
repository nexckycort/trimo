import { describe, expect, test } from 'bun:test'
import { draggedThumbStart, pagedThumbStart, thumbTravel } from './scrollbar'

const thumb = { start: 0.2, size: 0.25 }

describe('scrollbar', () => {
  test('the thumb travels from the left edge to the right edge', () => {
    expect(thumbTravel({ start: 0, size: 0.25 })).toBe(0)
    expect(thumbTravel({ start: 0.75, size: 0.25 })).toBe(1)
    expect(thumbTravel({ start: 0, size: 1 })).toBe(0)
  })

  test('clicking the track pages one view toward the click', () => {
    expect(pagedThumbStart(thumb, true)).toBeCloseTo(0.45)
    expect(pagedThumbStart(thumb, false)).toBeCloseTo(-0.05)
  })

  test('dragging the thumb across its free track covers the whole range', () => {
    const track = { trackPx: 600, thumbPx: 150 }
    expect(draggedThumbStart(thumb, 0, track)).toBe(0.2)
    expect(draggedThumbStart({ start: 0, size: 0.25 }, 450, track)).toBe(0.75)
  })

  test('a minimum-width thumb still maps the drag to the full range', () => {
    const track = { trackPx: 600, thumbPx: 24 }
    expect(draggedThumbStart({ start: 0, size: 0.01 }, 576, track)).toBeCloseTo(
      0.99
    )
  })

  test('a thumb that fills the track does not move', () => {
    expect(draggedThumbStart(thumb, 100, { trackPx: 600, thumbPx: 600 })).toBe(
      0.2
    )
  })
})
