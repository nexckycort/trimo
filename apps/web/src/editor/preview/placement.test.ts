import { describe, expect, test } from 'bun:test'
import {
  addKeyframe,
  addOverlay,
  type Asset,
  textRotationOf,
} from '@trimo/core'
import { threeClips } from '../timeline/fixtures.test-support'
import { applyPlacement, placementTargetAt } from './placement'

const frame = { width: 1920, height: 1080 }

const logo: Asset = {
  id: 'logo',
  uri: 'media/logo.png',
  kind: 'image',
  durationUs: 0,
  width: 200,
  height: 100,
}

const project = addOverlay(threeClips(), logo, 'o', 1_000_000)

describe('placement on the preview', () => {
  test('sizes an overlay from the frame width and its aspect', () => {
    const target = placementTargetAt(
      project,
      { scope: 'overlay', id: 'o' },
      1_500_000,
      frame
    )
    expect(target?.base).toEqual({ width: 1920, height: 960 })
    expect(target?.placement.scale).toBe(0.5)
    expect(target?.startUs).toBe(1_000_000)
  })

  test('fits a clip inside the frame', () => {
    const target = placementTargetAt(
      project,
      { scope: 'clip', id: 'b' },
      3_000_000,
      frame
    )
    expect(target?.base).toEqual({ width: 1920, height: 1080 })
    expect(target?.startUs).toBe(2_000_000)
  })

  test('scales a text through its size', () => {
    const selection = { scope: 'text', id: 'title' } as const
    const target = placementTargetAt(project, selection, 3_500_000, frame)
    if (!target) throw new Error('missing text')
    const next = applyPlacement(project, selection, 3_500_000, {
      ...target.placement,
      scale: target.placement.scale * 2,
      rotation: 30,
    })
    const text = next.texts.find((item) => item.id === 'title')
    expect(text?.size).toBeCloseTo(target.placement.scale * 2, 6)
    expect(text && textRotationOf(text)).toBe(30)
  })

  test('moving a keyframed overlay edits the keyframe at the playhead', () => {
    const target = { kind: 'overlay', id: 'o' } as const
    const keyed = addKeyframe(
      addKeyframe(project, target, 1_000_000),
      target,
      2_000_000
    )
    const next = applyPlacement(
      keyed,
      { scope: 'overlay', id: 'o' },
      2_000_000,
      { x: 0.2, y: 0.3, scale: 1, rotation: 0 }
    )
    const keyframes = next.overlays[0]?.keyframes ?? []
    expect(keyframes[1]?.transform).toMatchObject({ x: 0.2, y: 0.3, scale: 1 })
    expect(keyframes[0]?.transform.x).toBe(0.5)
  })

  test('ignores selections that cannot be placed', () => {
    expect(
      placementTargetAt(project, { scope: 'audio', id: 'music' }, 0, frame)
    ).toBeNull()
    expect(
      applyPlacement(project, { scope: 'audio', id: 'music' }, 0, {
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
      })
    ).toBe(project)
  })
})
