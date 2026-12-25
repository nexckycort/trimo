import { expect, test } from 'bun:test'
import {
  addKeyframe,
  addText,
  applyTextBlock,
  createProject,
  designLayers,
  insertClips,
  type Project,
  placeTextBlockFrame,
  TEXT_DESIGNS,
  textBlockFrame,
  type TextOverlay,
  textRotationOf,
} from '@trimo/core'
import { textPlacementAt } from '../timeline/keyframes'
import { blockBoxOf, boxPlacementAt, carriedPlacement } from './block-box'

const FRAME = { width: 450, height: 800 }

const found = <T>(item: T | undefined | null): T => {
  if (item === undefined || item === null) throw new Error('Nothing was found')
  return item
}

const block = applyTextBlock(
  addText(
    insertClips(
      createProject({ id: 'p1', name: 'Test', now: 0 }),
      [
        {
          clipId: 'clip-1',
          asset: {
            id: 'a1',
            uri: 'file:///media/a1.mp4',
            kind: 'video',
            durationUs: 5_000_000,
            width: 1080,
            height: 1920,
          },
        },
      ],
      0
    ),
    't',
    0,
    'Your text'
  ),
  't',
  designLayers(found(TEXT_DESIGNS[0]), ['one', 'two', 'three']),
  { timeUs: 0, placeholder: 'Your text' }
)

const textOf = (project: Project, id: string): TextOverlay =>
  found(project.texts.find((text) => text.id === id))

test('the box follows a block through its keyframes', () => {
  const moved = placeTextBlockFrame(
    addKeyframe(
      addKeyframe(block, { kind: 'text', id: 't' }, 0),
      { kind: 'text', id: 't' },
      2_000_000
    ),
    't',
    2_000_000,
    { ...found(textBlockFrame(block, 't', 0)), x: 0.45, y: 0.4 }
  )
  const text = textOf(moved, 't')
  const box = blockBoxOf(moved, text)
  const times = [0, 700_000, 2_000_000]
  times.forEach((timeUs) => {
    const frame = found(textBlockFrame(moved, 't', timeUs))
    const placement = boxPlacementAt(text, box, timeUs)
    expect(placement.x).toBeCloseTo(frame.x)
    expect(placement.y).toBeCloseTo(frame.y)
    expect(placement.size).toBeCloseTo(frame.size)
  })
})

test('what a gesture draws is where the block is placed', () => {
  const text = textOf(block, 't')
  const from = boxPlacementAt(text, blockBoxOf(block, text), 0)
  const to = { x: 0.45, y: 0.55, size: from.size * 0.9 }
  const placed = placeTextBlockFrame(block, 't', 0, { ...to, rotation: 30 })
  block.texts.forEach((member) => {
    const drawn = carriedPlacement(
      textPlacementAt(member, 0),
      from,
      to,
      30 - textRotationOf(text),
      FRAME
    )
    const committed = textOf(placed, member.id)
    expect(drawn.x).toBeCloseTo(committed.x)
    expect(drawn.y).toBeCloseTo(committed.y)
    expect(drawn.size).toBeCloseTo(committed.size)
  })
})

test('a loose text has no box and does not search the project for one', () => {
  const loose = addText(block, 'loose', 0, 'Alone')
  const unread = {
    ...loose,
    get texts(): Project['texts'] {
      throw new Error('The texts of the project were read')
    },
  }

  expect(blockBoxOf(unread, textOf(loose, 'loose'))).toBeNull()
})
