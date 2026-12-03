import { describe, expect, test } from 'bun:test'
import { previewProgress, previewTile } from './preview-math'

describe('transition previews', () => {
  test('hold each clip still at both ends of the loop', () => {
    expect(previewProgress(0.1)).toBe(0)
    expect(previewProgress(0.5)).toBe(0.5)
    expect(previewProgress(0.9)).toBe(1)
  })

  test('a fade goes through black halfway', () => {
    expect(previewTile('fade', 0.5, false).opacity).toBe(0)
    expect(previewTile('fade', 0.5, true).opacity).toBe(0)
    expect(previewTile('fade', 1, true).opacity).toBe(1)
  })

  test('a slide moves both clips together', () => {
    const outgoing = previewTile('slideLeft', 0.25, false)
    const incoming = previewTile('slideLeft', 0.25, true)

    expect(incoming.x - outgoing.x).toBe(1)
  })

  test('a wipe reveals the incoming clip from the left', () => {
    expect(previewTile('wipe', 0.3, true).scaleX).toBe(0.3)
    expect(previewTile('wipe', 0.3, false).scaleX).toBe(1)
  })

  test('a zoom out settles the incoming clip at full size', () => {
    expect(previewTile('zoomOut', 0, true).scale).toBe(2)
    expect(previewTile('zoomOut', 1, true).scale).toBe(1)
  })
})
