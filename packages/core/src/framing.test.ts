import { describe, expect, test } from 'bun:test'
import { setCanvasRatio } from './canvas.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import {
  fillClip,
  fillScale,
  fitClip,
  fitSize,
  flipClip,
  normalizeCrop,
  panCrop,
  rotateClip,
  setClipCrop,
} from './framing.ts'
import { addKeyframe, setClipTransformAt } from './keyframes.ts'
import { NO_CROP, type Project } from './project.ts'

const portrait = () =>
  setCanvasRatio(projectWith(videoAsset('a', 4_000_000)), '9:16')

const clip = (project: Project) => {
  const found = project.clips.at(0)
  if (!found) throw new Error('The project has no clip')
  return found
}

const landscape = { width: 1920, height: 1080 }
const tall = { width: 1080, height: 1920 }

describe('fitSize', () => {
  test('fits the source inside the canvas', () => {
    expect(fitSize(landscape, NO_CROP, tall)).toEqual({
      width: 1080,
      height: 607.5,
    })
  })

  test('fits the cropped region, not the whole source', () => {
    const crop = { left: 0.25, top: 0, right: 0.25, bottom: 0 }

    expect(fitSize(landscape, crop, tall)).toEqual({
      width: 1080,
      height: 1215,
    })
  })
})

describe('fillScale', () => {
  test('covers the canvas from the fit size', () => {
    expect(fillScale(landscape, NO_CROP, tall, 0)).toBeCloseTo(1920 / 607.5, 9)
  })

  test('a quarter turn swaps the sides it has to cover', () => {
    expect(fillScale(landscape, NO_CROP, tall, 90)).toBeCloseTo(1920 / 1080, 9)
  })

  test('a matching source already fills', () => {
    expect(fillScale(tall, NO_CROP, tall, 0)).toBeCloseTo(1, 9)
  })
})

describe('normalizeCrop', () => {
  test('keeps at least the minimum span visible', () => {
    expect(
      normalizeCrop({ left: 0.6, top: -1, right: 0.6, bottom: 2 })
    ).toEqual({ left: 0.6, top: 0, right: 0.30000000000000004, bottom: 0.9 })
  })
})

describe('setClipCrop', () => {
  test('crops the clip', () => {
    const crop = { left: 0.1, top: 0.2, right: 0.3, bottom: 0 }

    expect(clip(setClipCrop(portrait(), 'clip-a', crop)).crop).toEqual(crop)
  })

  test('returns the same project for the same crop or an unknown clip', () => {
    const project = portrait()

    expect(setClipCrop(project, 'clip-a', NO_CROP)).toBe(project)
    expect(setClipCrop(project, 'missing', { ...NO_CROP, left: 0.2 })).toBe(
      project
    )
  })
})

describe('flipClip', () => {
  test('toggles one axis at a time', () => {
    const flipped = flipClip(portrait(), 'clip-a', 'x')
    const back = flipClip(flipped, 'clip-a', 'x')

    expect([clip(flipped).flipX, clip(flipped).flipY]).toEqual([true, false])
    expect(clip(flipClip(portrait(), 'clip-a', 'y')).flipY).toBe(true)
    expect(clip(back).flipX).toBe(false)
  })
})

describe('fitClip and fillClip', () => {
  test('fill covers the canvas and fit returns to the fit size', () => {
    const filled = fillClip(portrait(), 'clip-a', 0)
    const fitted = fitClip(
      setClipTransformAt(filled, 'clip-a', 0, { x: 0.2 }),
      'clip-a',
      0
    )

    expect(clip(filled).transform.scale).toBeCloseTo(1920 / 607.5, 9)
    expect(clip(fitted).transform).toEqual(clip(portrait()).transform)
  })

  test('with keyframes they write the keyframe at the time', () => {
    const animated = addKeyframe(portrait(), { kind: 'clip', id: 'clip-a' }, 0)
    const filled = fillClip(animated, 'clip-a', 2_000_000)

    expect(clip(filled).keyframes.map((keyframe) => keyframe.offsetUs)).toEqual(
      [0, 2_000_000]
    )
    expect(clip(filled).transform).toBe(clip(animated).transform)
  })
})

describe('rotateClip', () => {
  test('turns a quarter at a time, wrapping at a half turn', () => {
    const once = rotateClip(portrait(), 'clip-a', 0)
    const twice = rotateClip(once, 'clip-a', 0)
    const thrice = rotateClip(twice, 'clip-a', 0)
    const full = rotateClip(thrice, 'clip-a', 0)

    expect(
      [once, twice, thrice, full].map(
        (project) => clip(project).transform.rotation
      )
    ).toEqual([90, 180, -90, 0])
  })

  test('snaps a free angle to the next quarter', () => {
    const tilted = setClipTransformAt(portrait(), 'clip-a', 0, { rotation: 30 })

    expect(clip(rotateClip(tilted, 'clip-a', 0)).transform.rotation).toBe(90)
  })
})

describe('panCrop', () => {
  const wide = { left: 0.25, right: 0.25, top: 0, bottom: 0 }

  test('follows the finger and keeps the size of the part that shows', () => {
    expect(panCrop(wide, 0.2, 0)).toEqual({ ...wide, left: 0.15, right: 0.35 })
  })

  test('stops at the edges of the picture', () => {
    expect(panCrop(wide, 5, 0)).toEqual({ ...wide, left: 0, right: 0.5 })
    expect(panCrop(wide, -5, 0)).toEqual({ ...wide, left: 0.5, right: 0 })
  })

  test('does not move a picture along the side that already fits', () => {
    expect(panCrop(wide, 0, 3)).toEqual(wide)
  })
})
