import { describe, expect, test } from 'bun:test'
import { resizeLinkedTexts } from './caption-group.ts'
import { DECORATION_FONT, decorationGlyph } from './decorations.ts'
import {
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { addKeyframe, evaluateTextPlacement } from './keyframes.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import type { Project, TextOverlay } from './project.ts'
import {
  blockShape,
  blockSteps,
  pickOne,
  seeded,
} from './text-block.test-support.ts'
import { setTextPlacementAt } from './text-placement.ts'
import { steadyTextSize, textSizeRange } from './text-size.ts'
import { rotateText, styleText, ungroupText } from './text.ts'

const LANDSCAPE = { width: 1920, height: 1080, fps: 30 }
const PORTRAIT = { width: 1080, height: 1920, fps: 30 }
const TARGET = { kind: 'text', id: 'top' } as const

const member = (id: string, place: Partial<TextOverlay>): TextOverlay => ({
  ...textOverlay(id, 0, 4_000_000),
  block: 'b1',
  ...place,
})

const tall = (canvas = LANDSCAPE): Project => ({
  ...projectWith(videoAsset('a', 10_000_000)),
  canvas,
  texts: [
    member('star', {
      font: DECORATION_FONT,
      text: decorationGlyph('star'),
      x: 0.6,
      y: 0.3,
      size: 0.4,
    }),
    member('top', { x: 0.45, y: 0.4 }),
    member('low', { y: 0.7, size: 0.03, rotation: -8 }),
  ],
})

const keyed = (project: Project) =>
  [0, 2_000_000].reduce(
    (next, timeUs) => addKeyframe(next, TARGET, timeUs),
    project
  )

const find = (project: Project, id: string) => {
  const text = project.texts.find((candidate) => candidate.id === id)
  if (!text) throw new Error(`There is no text ${id}`)
  return text
}

const opens = (project: Project) => decodeProject(encodeProject(project))._tag

const expectSameShape = (
  after: readonly number[],
  before: readonly number[]
) => {
  expect(before.length).toBeGreaterThan(0)
  expect(after).toHaveLength(before.length)
  after.forEach((value, index) =>
    expect(Math.abs(value - (before[index] ?? NaN))).toBeLessThan(1e-6)
  )
}

describe('a block turned next to an edge', () => {
  test('stays rigid and inside at every keyframe', () => {
    const low = setTextPlacementAt(keyed(tall()), 'top', 0, { y: 1 })
    const before = setTextPlacementAt(low, 'top', 2_000_000, { y: 0.4 })
    const turned = rotateText(before, 'low', 172)

    expect(opens(turned)).toBe('Ok')
    expectSameShape(blockShape(turned, 'top'), blockShape(before, 'top'))
  })

  test('comes back inside when there are no keyframes', () => {
    const before = setTextPlacementAt(tall(), 'top', 0, { y: 1 })
    const turned = rotateText(before, 'low', 172)

    expect(opens(turned)).toBe('Ok')
    expect(find(turned, 'top').size).toBe(find(before, 'top').size)
    expectSameShape(blockShape(turned, 'top'), blockShape(before, 'top'))
  })

  test('shrinks as one when it is taller than the canvas is wide', () => {
    const before = tall(PORTRAIT)
    const wide = {
      ...before,
      texts: before.texts.map((text) =>
        text.id === 'low' ? { ...text, y: 1 } : text
      ),
    }
    const turned = rotateText(wide, 'top', 90)

    expect(opens(turned)).toBe('Ok')
    expect(find(turned, 'top').size).toBeLessThan(find(wide, 'top').size)
    expectSameShape(blockShape(turned, 'top'), blockShape(wide, 'top'))
  })
})

test('any run of block edits leaves a rigid block that can be saved', () => {
  Array.from({ length: 200 }, (_, seed) => seed + 1).forEach((seed) => {
    const random = seeded(seed)
    const canvas = seed % 2 ? LANDSCAPE : PORTRAIT
    const start = seed % 3 ? keyed(tall(canvas)) : tall(canvas)
    Array.from({ length: 12 }).reduce<Project>((project) => {
      const steps = blockSteps(random, random() * 4_000_000)
      const step = pickOne(steps, random)
      const text = pickOne(project.texts, random)
      const next = step.run(project, text.id)
      if (opens(next) !== 'Ok')
        throw new Error(`Seed ${seed}: ${step.name} broke the project`)
      if (step.rigid)
        expectSameShape(blockShape(next, text.id), blockShape(project, text.id))
      return next
    }, start)
  })
})

describe('the size of a text', () => {
  test('a member changes size at every keyframe', () => {
    const before = setTextPlacementAt(keyed(tall()), 'top', 2_000_000, {
      size: 0.03,
    })
    const resized = resizeLinkedTexts(before, 'top', 2_000_000, 0.045)

    expect(
      evaluateTextPlacement(find(resized, 'top'), 2_000_000).size
    ).toBeCloseTo(0.045)
    expect(evaluateTextPlacement(find(resized, 'top'), 0).size).toBeCloseTo(
      0.09
    )
    expect(steadyTextSize(find(resized, 'top'))).toBeUndefined()
    expect(find(resized, 'low')).toBe(find(before, 'low'))
    expect(resizeLinkedTexts(resized, 'top', 2_000_000, 0.045)).toBe(resized)
  })

  test('a style without a time sets the size a member starts with', () => {
    const styled = styleText(keyed(tall()), 'top', { size: 0.09 })

    expect(
      find(styled, 'top').keyframes.map((keyframe) => keyframe.size)
    ).toEqual([0.09, 0.09])
    expect(steadyTextSize(find(styled, 'top'))).toBe(0.09)
  })

  test('a loose layer keeps the size it had in its block', () => {
    const loose = ungroupText(tall(), 'top')
    const big = {
      ...loose,
      texts: loose.texts.map((text) =>
        text.id === 'top' ? { ...text, size: 0.28 } : text
      ),
    }
    const moved = setTextPlacementAt(
      setTextPlacementAt(big, 'top', 0, { x: 0.2, size: 0.28 }),
      'star',
      0,
      { x: 0.2, size: 0.4 }
    )

    expect(find(moved, 'top')).toMatchObject({ x: 0.2, size: 0.28 })
    expect(find(moved, 'star')).toMatchObject({ x: 0.2, size: 0.4 })
    expect(textSizeRange(find(big, 'top'))).toEqual({ min: 0.02, max: 0.28 })
    expect(textSizeRange(find(tall(), 'star')).max).toBe(0.6)
  })
})
