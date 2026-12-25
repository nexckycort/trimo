import { describe, expect, test } from 'bun:test'
import { placeLinkedTexts } from './caption-group.ts'
import { DECORATION_FONT, decorationGlyph } from './decorations.ts'
import {
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { addKeyframe, evaluateTextPlacement } from './keyframes.ts'
import { textRows } from './lane-rows.ts'
import type { Project, TextOverlay } from './project.ts'
import { timelineTexts } from './text-block.ts'
import { setTextPlacementAt } from './text-placement.ts'
import {
  deleteText,
  duplicateText,
  MIN_TEXT_US,
  moveText,
  rotateText,
  splitText,
  styleText,
  textRotationOf,
  trimText,
  ungroupText,
} from './text.ts'

const member = (id: string, place: Partial<TextOverlay> = {}): TextOverlay => ({
  ...textOverlay(id, 1_000_000, 4_000_000),
  block: 'b1',
  ...place,
})

const blockProject = (): Project => ({
  ...projectWith(videoAsset('a', 10_000_000)),
  texts: [
    member('star', {
      font: DECORATION_FONT,
      text: decorationGlyph('star'),
      x: 0.6,
      y: 0.3,
      size: 0.1,
    }),
    member('top', { y: 0.4 }),
    member('low', { y: 0.6, size: 0.03 }),
    textOverlay('loose', 0, 1_000_000),
  ],
})

const find = (project: Project, id: string) => {
  const text = project.texts.find((candidate) => candidate.id === id)
  if (!text) throw new Error(`There is no text ${id}`)
  return text
}

const times = (project: Project, ...ids: string[]) =>
  ids.map((id) => [find(project, id).startUs, find(project, id).endUs])

const distance = (
  project: Project,
  from: string,
  to: string,
  timeUs = 1_000_000
) => {
  const a = evaluateTextPlacement(find(project, from), timeUs)
  const b = evaluateTextPlacement(find(project, to), timeUs)
  return Math.hypot(
    (a.x - b.x) * project.canvas.width,
    (a.y - b.y) * project.canvas.height
  )
}

describe('time', () => {
  test('moving a member moves the whole block', () => {
    const moved = moveText(blockProject(), 'low', 2_000_000)

    expect(times(moved, 'star', 'top', 'low')).toEqual(
      Array.from({ length: 3 }, () => [2_000_000, 5_000_000])
    )
    expect(times(moved, 'loose')).toEqual([[0, 1_000_000]])
  })

  test('trimming a member trims the whole block', () => {
    const trimmed = trimText(blockProject(), 'top', 'end', -1_000_000)

    expect(times(trimmed, 'star', 'top', 'low')).toEqual(
      Array.from({ length: 3 }, () => [1_000_000, 3_000_000])
    )
  })
})

describe('placement', () => {
  test('dragging a member keeps the layout', () => {
    const placed = setTextPlacementAt(blockProject(), 'top', 1_000_000, {
      x: 0.4,
      y: 0.5,
    })

    expect(find(placed, 'top')).toMatchObject({ x: 0.4, y: 0.5 })
    expect(find(placed, 'low').x).toBeCloseTo(0.4)
    expect(find(placed, 'low').y).toBeCloseTo(0.7)
    expect(find(placed, 'star').x).toBeCloseTo(0.5)
  })

  test('scaling a member scales sizes and distances alike', () => {
    const project = blockProject()
    const placed = setTextPlacementAt(project, 'top', 1_000_000, { size: 0.09 })

    expect(find(placed, 'low').size).toBeCloseTo(0.045)
    expect(find(placed, 'star').size).toBeCloseTo(0.15)
    expect(distance(placed, 'top', 'low')).toBeCloseTo(
      distance(project, 'top', 'low') * 1.5
    )
  })

  test('a drag past the edge stops the block without squashing it', () => {
    const project = blockProject()
    const placed = setTextPlacementAt(project, 'top', 1_000_000, {
      x: 2,
      y: -1,
    })

    expect(find(placed, 'star').x).toBeCloseTo(1)
    expect(find(placed, 'star').y).toBeCloseTo(0)
    expect(distance(placed, 'star', 'low')).toBeCloseTo(
      distance(project, 'star', 'low')
    )
  })

  test('scaling stops before the block outgrows the canvas', () => {
    const project = blockProject()
    const placed = setTextPlacementAt(project, 'top', 1_000_000, { size: 9 })

    expect(find(placed, 'top').size).toBeCloseTo(0.2)
    expect(find(placed, 'low').size).toBeCloseTo(0.1)
  })

  test('turning a member turns the others around it', () => {
    const project = blockProject()
    const turned = rotateText(project, 'top', 90)

    expect(textRotationOf(find(turned, 'star'))).toBe(90)
    expect(find(turned, 'low').y).toBeCloseTo(0.4)
    expect(find(turned, 'low').x).toBeLessThan(0.5)
    expect(distance(turned, 'star', 'low')).toBeCloseTo(
      distance(project, 'star', 'low')
    )
  })

  test('a gesture that turns, moves and scales keeps the block rigid', () => {
    const project = blockProject()
    const placed = placeLinkedTexts(project, 'top', 1_000_000, {
      x: 0.5,
      y: 0.5,
      size: 0.03,
      rotation: 30,
    })

    expect(find(placed, 'top')).toMatchObject({ x: 0.5, y: 0.5, rotation: 30 })
    expect(distance(placed, 'star', 'low')).toBeCloseTo(
      distance(project, 'star', 'low') / 2
    )
  })

  test('a keyframed move stays rigid between keyframes', () => {
    const project = blockProject()
    const target = { kind: 'text', id: 'top' } as const
    const keyed = addKeyframe(
      addKeyframe(project, target, 1_000_000),
      target,
      3_000_000
    )
    const placed = placeLinkedTexts(keyed, 'top', 3_000_000, {
      x: 0.45,
      y: 0.5,
      size: 0.12,
      rotation: 0,
    })

    expect(find(placed, 'low').keyframes).toHaveLength(2)
    expect(distance(placed, 'top', 'low', 2_000_000)).toBeCloseTo(
      distance(project, 'top', 'low') * 1.5
    )
  })

  test('returns the same project when nothing changes', () => {
    const project = blockProject()

    expect(
      placeLinkedTexts(project, 'top', 1_000_000, {
        x: 0.5,
        y: 0.4,
        size: 0.06,
        rotation: 0,
      })
    ).toBe(project)
  })
})

describe('layers', () => {
  test('deleting a member deletes the block only', () => {
    expect(deleteText(blockProject(), 'low').texts.map(({ id }) => id)).toEqual(
      ['loose']
    )
  })

  test('duplicating makes a second block after the first', () => {
    const copied = duplicateText(blockProject(), 'top', 'copy')

    expect(copied.texts.map(({ id, block }) => [id, block])).toEqual([
      ['star', 'b1'],
      ['top', 'b1'],
      ['low', 'b1'],
      ['copy-0', 'copy'],
      ['copy', 'copy'],
      ['copy-2', 'copy'],
      ['loose', undefined],
    ])
    expect(times(copied, 'copy', 'copy-0')).toEqual(
      Array.from({ length: 2 }, () => [4_000_000, 7_000_000])
    )
  })

  test('splitting cuts every member and leaves two blocks', () => {
    const split = splitText(blockProject(), 'top', 2_000_000, 'next')

    expect(times(split, 'star', 'low', 'next', 'next-0')).toEqual([
      [1_000_000, 2_000_000],
      [1_000_000, 2_000_000],
      [2_000_000, 4_000_000],
      [2_000_000, 4_000_000],
    ])
    expect(find(split, 'next-2').block).toBe('next')
  })

  test('editing one text leaves the others alone', () => {
    const project = blockProject()
    const styled = styleText(project, 'top', { text: 'Mine', color: '#ff0000' })

    expect(find(styled, 'top')).toMatchObject({ text: 'Mine', block: 'b1' })
    expect(find(styled, 'low')).toBe(find(project, 'low'))
  })

  test('a decoration keeps its glyph and takes a color', () => {
    const styled = styleText(blockProject(), 'star', {
      text: 'words',
      font: 'Anton-Regular',
      color: '#ff0000',
    })

    expect(find(styled, 'star')).toMatchObject({
      text: decorationGlyph('star'),
      font: DECORATION_FONT,
      color: '#ff0000',
    })
  })

  test('ungrouping lets each layer move alone', () => {
    const loose = ungroupText(blockProject(), 'top')
    const moved = moveText(loose, 'top', 0)

    expect(loose.texts.some((text) => 'block' in text)).toBe(false)
    expect(times(moved, 'top', 'low')).toEqual([
      [0, 3_000_000],
      [1_000_000, 4_000_000],
    ])
  })
})

describe('splitText on a plain text', () => {
  test('keeps the animation at each outer edge and shifts the keyframes', () => {
    const pop = { kind: 'pop', durationUs: 400_000 } as const
    const project: Project = {
      ...projectWith(videoAsset('a', 10_000_000)),
      texts: [
        {
          ...textOverlay('t', 0, 4_000_000),
          animIn: pop,
          animOut: pop,
          keyframes: [
            { offsetUs: 0, x: 0, y: 0.5, size: 0.06, easing: 'linear' },
            { offsetUs: 4_000_000, x: 1, y: 0.5, size: 0.06, easing: 'linear' },
          ],
        },
      ],
    }
    const split = splitText(project, 't', 1_000_000, 'u')

    expect([find(split, 't').animIn, find(split, 'u').animOut]).toEqual([
      pop,
      pop,
    ])
    expect([
      find(split, 't').animOut.kind,
      find(split, 'u').animIn.kind,
    ]).toEqual(['none', 'none'])
    expect(evaluateTextPlacement(find(split, 'u'), 2_000_000).x).toBeCloseTo(
      0.5
    )
  })

  test('refuses a cut too close to an edge', () => {
    const project = blockProject()

    expect(splitText(project, 'loose', MIN_TEXT_US - 1, 'u')).toBe(project)
    expect(splitText(project, 'missing', 500_000, 'u')).toBe(project)
  })
})

describe('the timeline', () => {
  test('shows one item per block, led by its first text', () => {
    expect(timelineTexts(blockProject().texts).map(({ id }) => id)).toEqual([
      'top',
      'loose',
    ])
  })

  test('packs a block into a single row', () => {
    const rows = textRows([
      ...blockProject().texts,
      textOverlay('over', 2_000_000, 3_000_000),
    ])

    expect(rows).toEqual([0, 0, 0, 0, 1])
  })
})
