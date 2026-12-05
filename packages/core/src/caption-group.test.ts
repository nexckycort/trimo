import { describe, expect, test } from 'bun:test'
import {
  captionPlacementOf,
  editLinkedTexts,
  linkedTextIds,
  placeCaptions,
  placeLinkedTexts,
  setCaptionLinked,
  styleLinkedTexts,
} from './caption-group.ts'
import { restyleCaptions } from './captions.ts'
import {
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { addKeyframe, removeKeyframe } from './keyframes.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import type { Project, TextOverlay } from './project.ts'
import { setTextAnimation } from './text.ts'

const caption = (id: string, startUs: number): TextOverlay => ({
  ...textOverlay(id, startUs, startUs + 1_000_000),
  y: 0.82,
  group: 'captions',
})

const captioned = (): Project => ({
  ...projectWith(videoAsset('a', 10_000_000)),
  texts: [
    textOverlay('title', 0, 2_000_000),
    caption('c1', 0),
    caption('c2', 1_000_000),
    caption('c3', 2_000_000),
  ],
})

const textOf = (project: Project, id: string) =>
  project.texts.find((text) => text.id === id)!

const layoutOf = (project: Project, id: string) => {
  const text = textOf(project, id)
  return { x: text.x, y: text.y, size: text.size, rotation: text.rotation }
}

describe('placeLinkedTexts', () => {
  test('moving one caption gives every caption the same place, size and angle', () => {
    const before = captioned()
    const after = placeLinkedTexts(before, 'c2', 1_500_000, {
      x: 0.4,
      y: 0.3,
      size: 0.08,
      rotation: 15,
    })
    const moved = { x: 0.4, y: 0.3, size: 0.08, rotation: 15 }
    expect(layoutOf(after, 'c1')).toEqual(moved)
    expect(layoutOf(after, 'c2')).toEqual(moved)
    expect(layoutOf(after, 'c3')).toEqual(moved)
    expect(textOf(after, 'title')).toBe(textOf(before, 'title'))
  })

  test('captions that drifted apart land on the moved one', () => {
    const before = placeLinkedTexts(
      setCaptionLinked(
        placeLinkedTexts(setCaptionLinked(captioned(), 'c3', false), 'c3', 0, {
          y: 0.1,
        }),
        'c3',
        true
      ),
      'c1',
      0,
      { y: 0.6 }
    )
    expect(
      before.texts.filter((text) => text.group).map((text) => text.y)
    ).toEqual([0.6, 0.6, 0.6])
  })

  test('a plain text moves alone', () => {
    const before = captioned()
    const after = placeLinkedTexts(before, 'title', 0, { y: 0.2 })
    expect(textOf(after, 'title').y).toBe(0.2)
    expect(textOf(after, 'c1')).toBe(textOf(before, 'c1'))
  })

  test('a move that changes nothing returns the same project', () => {
    const project = captioned()
    expect(placeLinkedTexts(project, 'c1', 0, { x: 0.5, y: 0.82 })).toBe(
      project
    )
    expect(placeLinkedTexts(project, 'missing', 0, { y: 0.1 })).toBe(project)
  })

  test('the group skips an unlinked caption, and an unlinked caption moves alone', () => {
    const before = setCaptionLinked(captioned(), 'c2', false)
    const groupMoved = placeLinkedTexts(before, 'c1', 0, { y: 0.3 })
    expect(textOf(groupMoved, 'c2').y).toBe(0.82)
    expect(textOf(groupMoved, 'c3').y).toBe(0.3)
    const aloneMoved = placeLinkedTexts(groupMoved, 'c2', 1_000_000, {
      y: 0.95,
      rotation: 90,
    })
    expect(layoutOf(aloneMoved, 'c2')).toEqual({
      x: 0.5,
      y: 0.95,
      size: 0.06,
      rotation: 90,
    })
    expect(textOf(aloneMoved, 'c1')).toBe(textOf(groupMoved, 'c1'))
    expect(textOf(aloneMoved, 'c3')).toBe(textOf(groupMoved, 'c3'))
  })
})

describe('styleLinkedTexts', () => {
  test('a look change reaches every linked caption', () => {
    const after = styleLinkedTexts(captioned(), 'c1', {
      color: '#ff0000',
      font: 'serif',
      stroke: { color: '#000000', width: 0.1 },
    })
    ;['c1', 'c2', 'c3'].forEach((id) => {
      expect(textOf(after, id).color).toBe('#ff0000')
      expect(textOf(after, id).font).toBe('serif')
      expect(textOf(after, id).stroke).toEqual({ color: '#000000', width: 0.1 })
    })
    expect(textOf(after, 'title').color).toBe('#ffffff')
  })

  test('new words stay on the caption that was edited', () => {
    const after = styleLinkedTexts(captioned(), 'c2', { text: 'Hola' })
    expect(after.texts.map((text) => text.text)).toEqual([
      'title',
      'c1',
      'Hola',
      'c3',
    ])
  })
})

describe('editLinkedTexts', () => {
  test('runs any text edit over the linked captions', () => {
    const after = editLinkedTexts(captioned(), 'c3', (project, id) =>
      setTextAnimation(project, id, 'in', { kind: 'fade' })
    )
    expect(after.texts.map((text) => text.animIn.kind)).toEqual([
      'none',
      'fade',
      'fade',
      'fade',
    ])
  })
})

describe('setCaptionLinked', () => {
  test('linking again snaps the caption back to the group', () => {
    const unlinked = setCaptionLinked(captioned(), 'c2', false)
    const apart = styleLinkedTexts(
      placeLinkedTexts(unlinked, 'c2', 1_000_000, { y: 0.95, rotation: 45 }),
      'c2',
      { color: '#00ff00' }
    )
    const group = placeLinkedTexts(apart, 'c1', 0, { y: 0.3, size: 0.09 })
    const linked = setCaptionLinked(group, 'c2', true)
    expect(layoutOf(linked, 'c2')).toEqual({
      x: 0.5,
      y: 0.3,
      size: 0.09,
      rotation: 0,
    })
    expect(textOf(linked, 'c2').color).toBe('#ffffff')
    expect(textOf(linked, 'c2').text).toBe('c2')
    expect(linkedTextIds(linked, 'c1')).toEqual(['c1', 'c2', 'c3'])
  })

  test('the only caption left keeps its place when linked again', () => {
    const alone: Project = {
      ...captioned(),
      texts: [{ ...caption('c1', 0), y: 0.2, unlinked: true }],
    }
    expect(textOf(setCaptionLinked(alone, 'c1', true), 'c1').y).toBe(0.2)
  })

  test('does nothing to a plain text or when the state is already that', () => {
    const project = captioned()
    expect(setCaptionLinked(project, 'title', false)).toBe(project)
    expect(setCaptionLinked(project, 'c1', true)).toBe(project)
    const unlinked = setCaptionLinked(project, 'c1', false)
    expect(setCaptionLinked(unlinked, 'c1', false)).toBe(unlinked)
  })

  test('the unlinked state survives a save, and a file without it means linked', () => {
    const saved = decodeProject(
      encodeProject(setCaptionLinked(captioned(), 'c2', false))
    )
    if (saved._tag !== 'Ok') throw new Error('The project did not decode')
    expect(linkedTextIds(saved.project, 'c1')).toEqual(['c1', 'c3'])
    expect(linkedTextIds(saved.project, 'c2')).toEqual(['c2'])
  })
})

describe('keyframes on a caption', () => {
  test('a keyframe detaches the caption, and removing it does not link it back', () => {
    const target = { kind: 'text', id: 'c2' } as const
    const keyed = addKeyframe(captioned(), target, 1_200_000)
    expect(textOf(keyed, 'c2').unlinked).toBe(true)
    const moved = placeLinkedTexts(keyed, 'c1', 0, { y: 0.3 })
    expect(textOf(moved, 'c2').y).toBe(0.82)
    expect(textOf(moved, 'c2').keyframes).toHaveLength(1)
    const cleared = removeKeyframe(moved, target, 1_200_000)
    expect(linkedTextIds(cleared, 'c2')).toEqual(['c2'])
  })

  test('a caption keyframed before links existed is on its own, and linking drops its keyframes', () => {
    const old: Project = {
      ...captioned(),
      texts: captioned().texts.map((text) =>
        text.id === 'c2'
          ? {
              ...text,
              keyframes: [
                { offsetUs: 0, x: 0.2, y: 0.2, size: 0.06, easing: 'linear' },
              ],
            }
          : text
      ),
    }
    expect(linkedTextIds(old, 'c1')).toEqual(['c1', 'c3'])
    const linked = setCaptionLinked(old, 'c2', true)
    expect(textOf(linked, 'c2').keyframes).toEqual([])
    expect(textOf(linked, 'c2').y).toBe(0.82)
  })

  test('a keyframe on a plain text leaves it as it was', () => {
    const keyed = addKeyframe(
      captioned(),
      { kind: 'text', id: 'title' },
      500_000
    )
    expect(textOf(keyed, 'title').unlinked).toBeUndefined()
  })
})

describe('the remembered placement', () => {
  test('reads the place of the linked captions', () => {
    const moved = placeLinkedTexts(captioned(), 'c1', 0, {
      y: 0.3,
      rotation: -10,
    })
    expect(captionPlacementOf(moved)).toEqual({
      x: 0.5,
      y: 0.3,
      size: 0.06,
      rotation: -10,
    })
    expect(captionPlacementOf(projectWith(videoAsset('a', 1_000_000)))).toBe(
      null
    )
  })

  test('new captions land where the last ones were left', () => {
    const placement = { x: 0.3, y: 0.25, size: 0.07, rotation: 5 }
    const placed = placeCaptions(captioned(), placement)
    ;['c1', 'c2', 'c3'].forEach((id) =>
      expect(layoutOf(placed, id)).toEqual(placement)
    )
    const none = projectWith(videoAsset('a', 1_000_000))
    expect(placeCaptions(none, placement)).toBe(none)
  })

  test('a style preset restyles the linked captions only', () => {
    const before = placeLinkedTexts(
      setCaptionLinked(captioned(), 'c2', false),
      'c2',
      1_000_000,
      { y: 0.1 }
    )
    const after = restyleCaptions(before, 'bold')
    expect(textOf(after, 'c1').color).toBe('#ffd60a')
    expect(textOf(after, 'c2')).toBe(textOf(before, 'c2'))
  })
})
