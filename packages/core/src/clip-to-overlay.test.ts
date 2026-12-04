import { describe, expect, test } from 'bun:test'
import { setClipSpeed } from './clip-timing.ts'
import { canMoveClipToOverlay, moveClipToOverlay } from './clip-to-overlay.ts'
import { imageAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import { projectDurationUs, splitClip } from './timeline.ts'

const threeParts = () => {
  const whole = projectWith(videoAsset('a', 9_000_000))
  return splitClip(splitClip(whole, 3_000_000, 'b'), 6_000_000, 'c')
}

describe('moveClipToOverlay', () => {
  test('lifts a piece out of the main track at the time it played', () => {
    const project = threeParts()
    const middle = project.clips[1]
    const next = moveClipToOverlay(project, 'b', 'o1')
    expect(next.clips.map((clip) => clip.id)).toEqual(['clip-a', 'c'])
    expect(projectDurationUs(next)).toBe(6_000_000)
    expect(next.overlays).toEqual([
      expect.objectContaining({
        id: 'o1',
        assetId: 'a',
        startUs: 3_000_000,
        inUs: middle?.inUs,
        outUs: middle?.outUs,
        volume: 1,
      }),
    ])
  })

  test('keeps the size the clip had on the canvas', () => {
    const project = projectWith(videoAsset('a', 4_000_000), imageAsset('tall'))
    const wide = moveClipToOverlay(project, 'clip-a', 'o1').overlays[0]
    expect(wide?.transform.scale).toBe(1)
    const tall = moveClipToOverlay(project, 'clip-tall', 'o2').overlays[0]
    expect(tall?.transform.scale).toBeCloseTo((1080 / 1920) * (1080 / 1920))
  })

  test('refuses the only clip and clips with a changed speed', () => {
    const single = projectWith(videoAsset('a', 4_000_000))
    expect(moveClipToOverlay(single, 'clip-a', 'o1')).toBe(single)
    const fast = setClipSpeed(threeParts(), 'b', 2)
    const clip = fast.clips[1]
    expect(clip && canMoveClipToOverlay(fast, clip)).toBe(false)
    expect(moveClipToOverlay(fast, 'b', 'o1')).toBe(fast)
  })
})
