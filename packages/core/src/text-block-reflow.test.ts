import { describe, expect, test } from 'bun:test'
import { isDecoration } from './decorations.ts'
import {
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { addKeyframe } from './keyframes.ts'
import type { Project } from './project.ts'
import { applyTextBlock } from './text-block-template.ts'
import { turnAround } from './text-block.ts'
import { designLayers, TEXT_DESIGNS } from './text-designs/index.ts'
import { estimateLineCount, lineHeightOf } from './text-metrics.ts'
import { setTextPlacementAt } from './text-placement.ts'
import { rotateText, styleText } from './text.ts'

const LONG = 'A phrase too long for a single line'
const PORTRAIT = { width: 1080, height: 1920, fps: 30 }
const ASPECT = PORTRAIT.width / PORTRAIT.height
const NARROW = 0.9 * ASPECT
const options = { timeUs: 1_000_000, placeholder: 'Your text' }

const layers = (id: string) => {
  const design = TEXT_DESIGNS.find((candidate) => candidate.id === id)
  if (!design) throw new Error(`There is no design ${id}`)
  return designLayers(design, ['wait', 'Wow', 'end'])
}
const project = (words = 'Your text'): Project => ({
  ...projectWith(videoAsset('a', 10_000_000)),
  canvas: PORTRAIT,
  texts: [{ ...textOverlay('t', 0, 4_000_000), y: 0.5, text: words }],
})
const applied = (id: string, words?: string) =>
  applyTextBlock(project(words), 't', layers(id), options)
const at = <T>(items: readonly T[], index: number): T => {
  const item = items[index]
  if (item === undefined) throw new Error(`There is no item ${index}`)
  return item
}
const offsets = (value: Project) =>
  value.texts.map((text) => text.y - at(value.texts, 0).y)
const byText = (value: Project, words: string) =>
  value.texts.find((text) => text.text === words)!
const spots = (value: Project) =>
  value.texts.flatMap((text) =>
    [text, ...text.keyframes].map(({ x, y, size }) => [x, y, size])
  )
const expectSameSpots = (a: Project, b: Project) => {
  const wanted = spots(b).flat()
  spots(a)
    .flat()
    .forEach((value, index) => expect(value).toBeCloseTo(at(wanted, index), 9))
}
const linesOf = (value: Project, words: string) =>
  estimateLineCount(byText(value, words), NARROW)

describe('estimateLineCount', () => {
  const look = { font: 'LuckiestGuy-Regular', size: 0.088, background: false }

  test('wraps words that do not fit and keeps a lone long word whole', () => {
    expect(estimateLineCount({ ...look, text: 'Genial' }, NARROW)).toBe(1)
    expect(estimateLineCount({ ...look, text: 'Super genial' }, NARROW)).toBe(2)
    expect(
      estimateLineCount({ ...look, text: 'Supercalifragilistic' }, NARROW)
    ).toBe(1)
    expect(estimateLineCount({ ...look, text: 'a\nb c' }, NARROW)).toBe(2)
  })
})

describe('longer words in a design', () => {
  test('push the other words away and leave the backdrop in place', () => {
    const before = applied('comicBurst')
    const id = byText(before, 'Wow').id
    const after = styleText(before, id, { text: 'Super genial' })
    const big = byText(after, 'Super genial')
    const line = lineHeightOf(big.font) * big.size

    expect(linesOf(after, 'Super genial')).toBe(2)
    expect(
      Math.hypot(
        (byText(before, 'wait').x - byText(after, 'wait').x) * ASPECT,
        byText(before, 'wait').y - byText(after, 'wait').y
      )
    ).toBeCloseTo(line / 2, 9)
    expect(byText(after, 'wait').y).toBeLessThan(byText(before, 'wait').y)
    expect([big.x, big.y]).toEqual([
      byText(before, 'Wow').x,
      byText(before, 'Wow').y,
    ])
    expect(after.texts.find(isDecoration)).toEqual(
      before.texts.find(isDecoration)!
    )
  })

  test('give the space back when they are short again', () => {
    for (const { id } of TEXT_DESIGNS) {
      const before = applied(id)
      for (const text of before.texts.filter((item) => !isDecoration(item))) {
        const long = styleText(before, text.id, { text: LONG })
        expectSameSpots(styleText(long, text.id, { text: text.text }), before)
      }
    }
  })

  test('keep every other word of a design clear', () => {
    for (const { id } of TEXT_DESIGNS) {
      const before = applied(id)
      const words = before.texts.filter((item) => !isDecoration(item))
      for (const text of words) {
        const after = styleText(before, text.id, { text: LONG })
        const added =
          ((linesOf(after, LONG) - 1) * lineHeightOf(text.font) * text.size) / 2
        for (const other of words.filter((word) => word !== text)) {
          const moved = after.texts.find((item) => item.id === other.id)!
          const gap = Math.abs(other.y - text.y)
          if (gap > 0.045 && added > 0)
            expect(Math.abs(moved.y - text.y)).toBeGreaterThan(
              gap + added * 0.9
            )
        }
      }
    }
  })

  test('move along the rotated block', () => {
    const upright = applied('comicBurst')
    const id = byText(upright, 'Wow').id
    const turned = rotateText(upright, id, 90 + -6)
    const after = styleText(turned, id, { text: 'Super genial' })
    const small = byText(after, 'wait')
    const was = byText(turned, 'wait')

    expect(small.y).toBeCloseTo(was.y, 1)
    expect(Math.abs(small.x - was.x) * ASPECT).toBeGreaterThan(0.03)
    const straight = byText(
      styleText(upright, id, { text: 'Super genial' }),
      'wait'
    )
    const back = turnAround(small, byText(after, 'Super genial'), -90, ASPECT)
    expect(back.x).toBeCloseTo(straight.x, 6)
    expect(back.y).toBeCloseTo(straight.y, 6)
  })

  test('move every keyframe and count lines at the largest size', () => {
    const still = applied('comicBurst')
    const id = byText(still, 'Wow').id
    const keyed = [
      { timeUs: 0, size: 0.03 },
      { timeUs: 2_000_000, size: 0.09 },
    ].reduce(
      (next, { timeUs, size }) =>
        setTextPlacementAt(
          addKeyframe(next, { kind: 'text', id }, timeUs),
          id,
          timeUs,
          { size }
        ),
      still
    )
    const after = styleText(keyed, id, { text: 'Super genial' })
    const travel = byText(after, 'wait').keyframes.map(
      (keyframe, index) =>
        at(byText(keyed, 'wait').keyframes, index).y - keyframe.y
    )

    expect(travel[0]).toBeGreaterThan(0.01)
    expect(at(travel, 1) / at(travel, 0)).toBeCloseTo(3, 5)
  })

  test('leave a plain text and a phrase that fits alone', () => {
    const plain = project()
    expect(styleText(plain, 't', { text: LONG }).texts[0]).toEqual({
      ...at(plain.texts, 0),
      text: LONG,
    })
    const block = applied('comicBurst')
    const id = byText(block, 'Wow').id
    expectSameSpots(styleText(block, id, { text: 'Yes' }), block)
  })
})

describe('a design on words that are already long', () => {
  test('makes room for them and stays put when chosen again', () => {
    for (const { id } of TEXT_DESIGNS) {
      const once = applied(id, LONG)
      const same = styleText(applied(id), 't', { text: LONG })
      offsets(once).forEach((offset, index) =>
        expect(offset).toBeCloseTo(at(offsets(same), index), 6)
      )
      expect(applyTextBlock(once, 't', layers(id), options)).toBe(once)
    }
  })
})
