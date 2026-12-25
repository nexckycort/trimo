import { describe, expect, test } from 'bun:test'
import {
  addCaptionCues,
  addKeyframe,
  addOverlay,
  addText,
  applyTextBlock,
  type Asset,
  designLayers,
  setCaptionLinked,
  TEXT_DESIGNS,
  textRotationOf,
  ungroupText,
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

  test('moving a linked caption moves its linked peers', () => {
    const captioned = setCaptionLinked(
      addCaptionCues(
        project,
        [
          { text: 'First', startUs: 0, endUs: 1_000_000 },
          { text: 'Second', startUs: 1_000_000, endUs: 2_000_000 },
          { text: 'Separate', startUs: 2_000_000, endUs: 3_000_000 },
        ],
        'classic',
        (index) => `caption-${index}`
      ),
      'caption-2',
      false
    )
    const moved = applyPlacement(
      captioned,
      { scope: 'text', id: 'caption-0' },
      500_000,
      { x: 0.2, y: 0.3, scale: 0.06, rotation: 10 }
    )
    expect(moved.texts.slice(1, 3).map((text) => [text.x, text.y])).toEqual([
      [0.2, 0.3],
      [0.2, 0.3],
    ])
    expect(moved.texts.at(-1)).toBe(captioned.texts.at(-1))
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

const [design] = TEXT_DESIGNS
if (!design) throw new Error('There are no text designs')
const block = applyTextBlock(
  addText(threeClips(), 't', 0, 'Your text'),
  't',
  designLayers(design, ['one', 'two', 'three']),
  { timeUs: 0, placeholder: 'Your text' }
)

test('moving a layer after ungrouping keeps its size', () => {
  const sizes = { small: 0.01, large: 0.45 }
  const loose = ungroupText(
    {
      ...block,
      texts: block.texts.map((text) => ({
        ...text,
        size: text.id === 't' ? sizes.small : sizes.large,
      })),
    },
    't'
  )
  block.texts.forEach(({ id }) => {
    const selection = { scope: 'text', id } as const
    const target = placementTargetAt(loose, selection, 0, frame)!
    const scale = id === 't' ? sizes.small : sizes.large
    expect(target.limits.minScale).toBeLessThanOrEqual(scale)
    expect(target.limits.maxScale).toBeGreaterThanOrEqual(scale)
    const moved = applyPlacement(loose, selection, 0, {
      ...target.placement,
      x: 0.3,
    })
    expect(moved.texts.find((text) => text.id === id)).toMatchObject({
      x: 0.3,
      size: scale,
    })
  })
})

test('a text block has one box and moves, scales and turns as one', () => {
  const selection = { scope: 'text', id: 't' } as const
  const target = placementTargetAt(block, selection, 0, frame)!
  expect(target.member?.base.height).toBeGreaterThan(0)
  expect(target.placement.y).not.toBeCloseTo(target.member!.placement.y)

  const wanted = {
    ...target.placement,
    x: 0.4,
    y: 0.5,
    scale: target.placement.scale * 1.5,
    rotation: 45,
  }
  const next = placementTargetAt(
    applyPlacement(block, selection, 0, wanted),
    selection,
    0,
    frame
  )!
  expect(next.placement.x).toBeCloseTo(0.4)
  expect(next.placement.y).toBeCloseTo(0.5)
  expect(next.placement.scale).toBeCloseTo(wanted.scale)
  expect(next.placement.rotation).toBeCloseTo(45)
})
