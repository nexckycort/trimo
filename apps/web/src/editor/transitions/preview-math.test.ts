import { describe, expect, test } from 'bun:test'
import {
  previewFlash,
  previewFrames,
  previewProgress,
  previewTile,
} from './preview-math'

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

    expect(outgoing.x).toBe(-0.25)
    expect(incoming.x).toBe(0.75)
  })

  test('a wipe reveals the incoming clip from the left', () => {
    expect(previewTile('wipe', 0.3, true).scaleX).toBe(0.3)
    expect(previewTile('wipe', 0.3, false).scaleX).toBe(1)
  })

  test('a zoom out settles the incoming clip at full size', () => {
    expect(previewTile('zoomOut', 0, true).scale).toBe(2)
    expect(previewTile('zoomOut', 1, true).scale).toBe(1)
  })

  test('a slide down moves both clips down together', () => {
    expect(previewTile('slideDown', 0.25, false).y).toBe(0.25)
    expect(previewTile('slideDown', 0.25, true).y).toBe(-0.75)
  })

  test('a flash goes through white and cuts at the middle', () => {
    expect(previewFlash('flash', 0.5)).toBe(1)
    expect(previewFlash('flash', 0)).toBe(0)
    expect(previewFlash('fade', 0.5)).toBe(0)
    expect(previewTile('flash', 0.4, true).opacity).toBe(0)
    expect(previewTile('flash', 0.6, true).opacity).toBe(1)
  })

  test('a spin turns both clips half a turn as they shrink', () => {
    expect(previewTile('spin', 0.5, false).rotate).toBe(90)
    expect(previewTile('spin', 0.5, true).rotate).toBe(-90)
    expect(previewTile('spin', 0.5, true).scale).toBe(0.5)
    expect(previewTile('spin', 1, true).rotate).toBe(0)
  })

  test('a glitch jitters only while it runs', () => {
    expect(Math.abs(previewTile('glitch', 0, false).x)).toBe(0)
    expect(Math.abs(previewTile('glitch', 1, true).x)).toBe(0)
    expect(previewTile('glitch', 0.35, false).x).not.toBe(0)
  })

  test('frames loop from the outgoing clip to the incoming one', () => {
    const frames = previewFrames('slideLeft', true)
    expect(frames[0]?.transform).toBe(
      'translate(100%, 0%) rotate(0deg) scale(1) scaleX(1)'
    )
    expect(frames.at(-1)?.transform).toBe(
      'translate(0%, 0%) rotate(0deg) scale(1) scaleX(1)'
    )
  })
})
