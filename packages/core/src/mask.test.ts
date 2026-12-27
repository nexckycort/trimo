import { describe, expect, test } from 'bun:test'
import { duplicateClip } from './clip-timing.ts'
import { moveClipToOverlay } from './clip-to-overlay.ts'
import { describeChange } from './describe-change.ts'
import { toEngineTimeline } from './engine.ts'
import { setClipFilter } from './filters.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { flipClip, setClipCrop } from './framing.ts'
import { applyClipLook, clipLookOf } from './look-preset.ts'
import type { Mask, MaskShape } from './look-schema.ts'
import { copyClipLookToAll, setMask } from './look.ts'
import {
  legacyCoverage,
  maskCoverage,
  maskFixture,
} from './mask.test-support.ts'
import { chooseMaskShape, DEFAULT_MASK, engineMask, flipMask } from './mask.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import type { Project } from './project.ts'
import { createTemplate, fillSlot } from './template.ts'
import { splitClip } from './timeline.ts'

const clip = { kind: 'clip', id: 'clip-a' } as const
const FACE: Mask = {
  shape: 'circle',
  feather: 0.4,
  invert: false,
  x: 0.3,
  y: 0.4,
  width: 0.5,
  height: 0.7,
  rotation: 15,
}

const base = () =>
  projectWith(videoAsset('a', 4_000_000), videoAsset('b', 2_000_000))
const masked = () => setMask(base(), clip, FACE)

const engineMaskOf = (project: Project) => {
  const mask = toEngineTimeline(project).segments[0]?.mask
  if (!mask) throw new Error('The first clip has no mask')
  return mask
}

const SIZES = [
  { width: 192, height: 108 },
  { width: 108, height: 192 },
]

const everyPoint = (
  size: { width: number; height: number },
  visit: (x: number, y: number) => void
) =>
  Array.from({ length: size.height / 6 }, (_row, row) =>
    Array.from({ length: size.width / 6 }, (_column, column) =>
      visit(column * 6, row * 6)
    )
  )

describe('setMask', () => {
  test('masks a main clip and clears it again', () => {
    expect(masked().clips[0]?.mask).toEqual(FACE)
    expect(setMask(masked(), clip, null).clips[0]?.mask).toBeNull()
  })

  test('an unchanged mask returns the same project', () => {
    const project = masked()

    expect(setMask(project, clip, { ...FACE })).toBe(project)
    expect(setMask(base(), clip, null).clips).toEqual(base().clips)
  })

  test('returning a field to its default is a change', () => {
    const { x: _, ...centred } = FACE
    const project = setMask(masked(), clip, centred)

    expect(project.clips[0]?.mask).toEqual(centred)
    expect(setMask(project, clip, { ...centred, x: 0.5 })).toBe(project)
  })

  test('keeps values in range and wraps the rotation', () => {
    const project = setMask(base(), clip, {
      ...FACE,
      x: 9,
      width: 0,
      rotation: 270,
    })

    expect(project.clips[0]?.mask).toMatchObject({
      x: 1.5,
      width: 0.05,
      rotation: -90,
    })
  })
})

describe('chooseMaskShape', () => {
  test('a line starts with a long dissolve and a shape with a short one', () => {
    expect(chooseMaskShape(null, 'linear')?.feather).toBe(0.5)
    expect(chooseMaskShape(null, 'circle')).toEqual(DEFAULT_MASK)
    expect(chooseMaskShape(FACE, 'star')).toEqual({ ...FACE, shape: 'star' })
    expect(chooseMaskShape(FACE, null)).toBeNull()
  })
})

describe('edits that keep the mask of a clip', () => {
  test('splitting and duplicating', () => {
    const split = splitClip(masked(), 1_000_000, 'tail')
    const duplicated = duplicateClip(masked(), 'clip-a', 'copy')

    expect(split.clips.slice(0, 2).map((item) => item.mask)).toEqual([
      FACE,
      FACE,
    ])
    expect(duplicated.clips.slice(0, 2).map((item) => item.mask)).toEqual([
      FACE,
      FACE,
    ])
  })

  test('copying a look onto it', () => {
    const project = setClipFilter(masked(), 'clip-b', 'sepia')
    const source = project.clips[1]
    if (!source) throw new Error('Missing source clip')
    const look = clipLookOf(source, undefined)
    const onto = copyClipLookToAll(project, 'clip-b')
    const pasted = applyClipLook(project, 'clip-a', look)
    expect(onto.clips[0]).toMatchObject({ filter: 'sepia', mask: FACE })
    expect(pasted.clips[0]).toMatchObject({ filter: 'sepia', mask: FACE })
  })

  test('moving it to an overlay', () => {
    expect(
      moveClipToOverlay(masked(), 'clip-a', 'o1').overlays[0]?.mask
    ).toEqual(FACE)
  })

  test('filling a template slot', () => {
    const template = createTemplate(masked(), { id: 't', name: 'T', now: 0 })
    const filled = fillSlot(
      template.project,
      'clip-a',
      videoAsset('c', 9_000_000)
    )

    expect(filled.clips[0]).toMatchObject({ assetId: 'c', mask: FACE })
  })

  test('a mask change is described as a look', () => {
    expect(describeChange(base(), masked())).toBe('look')
  })
})

describe('flipping', () => {
  test('the mask stays over the same part of the picture', () => {
    const crop = { left: 0.2, top: 0.1, right: 0, bottom: 0.1 }
    const project = setClipCrop(masked(), 'clip-a', crop)
    const before = engineMaskOf(project)
    const size = { width: 192, height: 108 }
    ;(['x', 'y'] as const).forEach((axis) => {
      const after = engineMaskOf(flipClip(project, 'clip-a', axis))
      everyPoint(size, (x, y) =>
        expect(maskCoverage(after, size, x, y)).toBeCloseTo(
          maskCoverage(before, size, x, y),
          6
        )
      )
    })
  })

  test('twice restores the mask', () => {
    const twice = flipMask(flipMask(FACE, 'y'), 'y')

    expect(twice.x).toBeCloseTo(0.3)
    expect(twice.y).toBeCloseTo(0.4)
    expect(twice.rotation).toBeCloseTo(15)
  })
})

describe('engineMask', () => {
  test.each(['circle', 'rect', 'heart', 'star'] as const)(
    'a saved %s without a placement draws as it always did',
    (shape: MaskShape) => {
      SIZES.forEach((size) =>
        [0, 0.35, 1].forEach((feather) => {
          const mask = { shape, feather, invert: feather === 1 }
          const engine = engineMask(mask, size)
          everyPoint(size, (x, y) =>
            expect(maskCoverage(engine, size, x, y)).toBeCloseTo(
              legacyCoverage(mask, size, x, y),
              9
            )
          )
        })
      )
    }
  )

  test('a line at full feather dissolves half the frame', () => {
    SIZES.forEach((size) => {
      const engine = engineMask(
        { shape: 'linear', feather: 1, invert: false },
        size
      )
      const at = (y: number) => maskCoverage(engine, size, 10, y * size.height)

      expect(at(0.24)).toBe(1)
      expect(at(0.5)).toBeCloseTo(0.5, 1)
      expect(at(0.76)).toBe(0)
    })
  })

  test('the middle of a thin band stays opaque under a wide feather', () => {
    const size = { width: 192, height: 108 }
    const engine = engineMask(
      { shape: 'mirror', feather: 1, invert: false, height: 0.2, y: 0.5 },
      size
    )

    expect(maskCoverage(engine, size, 10, 53.5)).toBeCloseTo(1)
  })

  test('the mask is placed on the cropped picture', () => {
    const size = { width: 200, height: 100 }
    const engine = engineMask(
      { shape: 'circle', feather: 0, invert: false },
      size,
      {
        crop: { left: 0.5, top: 0, right: 0, bottom: 0 },
        flipX: false,
        flipY: false,
      }
    )

    expect(maskCoverage(engine, size, 150, 50)).toBe(1)
    expect(maskCoverage(engine, size, 90, 50)).toBe(0)
  })

  test('matches the fixture the native engines are tested with', async () => {
    const saved: unknown = await Bun.file(
      new URL('../fixtures/masks/cases.json', import.meta.url)
    ).json()

    expect(JSON.parse(JSON.stringify(maskFixture()))).toEqual(saved)
  })
})

describe('project files with masks', () => {
  test('a version 3 file keeps its overlay mask and gains nothing', async () => {
    const decoded = decodeProject(
      await Bun.file(
        new URL('../fixtures/projects/v3/masked-overlay.json', import.meta.url)
      ).text()
    )

    expect(decoded._tag).toBe('Ok')
    if (decoded._tag !== 'Ok') return
    expect(decoded.migratedFrom).toBe(3)
    expect(decoded.project.overlays[0]?.mask).toEqual({
      shape: 'heart',
      feather: 0.25,
      invert: true,
    })
    expect(decoded.project.clips[0]).not.toHaveProperty('mask')
  })

  test('a placed mask survives a save', () => {
    const project = setMask(masked(), clip, { ...FACE, shape: 'linear' })

    expect(decodeProject(encodeProject(project))).toEqual({
      _tag: 'Ok',
      project,
      migratedFrom: null,
    })
  })
})
