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

const wordsOf = (value: Project) =>
  value.texts.filter((item) => !isDecoration(item))
const resized = (value: Project, size: number) =>
  setTextPlacementAt(value, 't', options.timeUs, { size })
const sizeOf = (value: Project) =>
  value.texts.find((text) => text.id === 't')!.size
const coveredBy = (value: Project) => {
  const size = sizeOf(value)
  const words = wordsOf(value)
  const halfOf = (text: (typeof words)[number]) =>
    (estimateLineCount(text, NARROW) * lineHeightOf(text.font) * text.size) / 2
  return words.flatMap((a, index) =>
    words.slice(index + 1).map((b) => {
      const angle = ((a.rotation ?? 0) * Math.PI) / 180
      const away =
        (a.x - b.x) * ASPECT * Math.sin(angle) + (b.y - a.y) * Math.cos(angle)
      return Math.max(0, halfOf(a) + halfOf(b) - Math.abs(away)) / size
    })
  )
}

const gapAt = (value: Project, key: number) => {
  const [first, last] = [wordsOf(value).at(0)!, wordsOf(value).at(-1)!]
  return (
    (at(last.keyframes, key).y - at(first.keyframes, key).y) /
    at(first.keyframes, key).size
  )
}
const gap = (value: Project) =>
  wordsOf(value).at(-1)!.y - wordsOf(value).at(0)!.y

describe('a design made larger', () => {
  const PHRASE = 'Super genial de verdad'
  const SCALES = [1.25, 1.5, 2.2, 9]

  test('covers no more words than before when a phrase wraps', () => {
    const wrapped = TEXT_DESIGNS.flatMap(({ id }) => {
      const before = applied(id, PHRASE)
      const covered = coveredBy(before)
      return SCALES.map((scale) => {
        const after = resized(before, sizeOf(before) * scale)
        coveredBy(after).forEach((value, index) =>
          expect(value).toBeLessThan(at(covered, index) + 0.02)
        )
        return linesOf(after, PHRASE) > linesOf(before, PHRASE)
      })
    })
    expect(wrapped.filter(Boolean).length).toBeGreaterThan(20)
  })

  test('goes back to its shape when it is small again', () => {
    for (const { id } of TEXT_DESIGNS) {
      const before = applied(id, PHRASE)
      const stepped = [...SCALES, 3, 1.6, 1].reduce(
        (next, scale) => resized(next, sizeOf(before) * scale),
        before
      )
      const shape = (value: Project) =>
        value.texts.flatMap((text) => [
          text.x - at(value.texts, 0).x,
          text.y - at(value.texts, 0).y,
          text.size,
        ])
      shape(stepped).forEach((value, index) =>
        expect(value).toBeCloseTo(at(shape(before), index), 9)
      )
    }
  })

  test('is still the chosen design', () => {
    for (const { id } of TEXT_DESIGNS) {
      const larger = resized(applied(id, PHRASE), 0.12)
      expect(applyTextBlock(larger, 't', layers(id), options)).toBe(larger)
    }
  })

  test('keeps its shape when no line changes', () => {
    const before = applied('comicBurst')
    const after = resized(before, sizeOf(before) * 1.2)
    offsets(after).forEach((offset, index) =>
      expect(offset).toBeCloseTo(at(offsets(before), index) * 1.2, 9)
    )
  })

  test('makes room at every keyframe when one of them grows', () => {
    const small = applied('stackedTags', PHRASE)
    const keyed = [0, 2_000_000].reduce(
      (next, timeUs) => addKeyframe(next, { kind: 'text', id: 't' }, timeUs),
      small
    )
    const after = setTextPlacementAt(keyed, 't', 2_000_000, {
      size: sizeOf(small) * 2,
    })
    expect(gapAt(after, 0)).toBeGreaterThan(gapAt(keyed, 0) + 0.1)
    expect(gapAt(after, 1)).toBeCloseTo(gapAt(after, 0), 9)
  })

  test('settles when the time is beside a keyframe that does not fit', () => {
    for (const { id } of TEXT_DESIGNS) {
      const keyed = [0, 2_000_000].reduce(
        (next, timeUs) => addKeyframe(next, { kind: 'text', id: 't' }, timeUs),
        applied(id, PHRASE)
      )
      const placed = setTextPlacementAt(keyed, 't', 1_970_000, { size: 9 })
      expect(byText(placed, PHRASE).keyframes).toHaveLength(2)
      for (const { x, y } of placed.texts.flatMap((text) => text.keyframes))
        expect(Math.min(x, y, 1 - x, 1 - y)).toBeGreaterThanOrEqual(-1e-9)
    }
  })

  test('also makes room for one phrase with a larger size or another font', () => {
    const before = applied('stackedTags', PHRASE)
    const large = styleText(before, 't', { size: sizeOf(before) * 2.5 })
    expect(gap(large)).toBeGreaterThan(gap(before) + 0.02)
    expectSameSpots(styleText(large, 't', { size: sizeOf(before) }), before)

    const wide = styleText(before, 't', { font: 'PressStart2P-Regular' })
    expect(gap(wide)).toBeGreaterThan(gap(before) + 0.01)
    const { font } = byText(before, PHRASE)
    expectSameSpots(styleText(wide, 't', { font }), before)
  })
})
