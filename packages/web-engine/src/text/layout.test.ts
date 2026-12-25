import { describe, expect, test } from 'bun:test'
import type { EngineText } from '@trimo/core'
import { layoutText, type Measure, textBoxes } from './layout.ts'

const measure: Measure = (text, family, size) => ({
  width: text.length * size * (family === 'wide' ? 1 : 0.5),
  ascent: size * 0.8,
  descent: size * 0.2,
})

const text = (overrides: Partial<EngineText> = {}): EngineText => ({
  id: 't',
  text: 'Hello world',
  startUs: 0,
  endUs: 3_000_000,
  x: 0.5,
  y: 0.5,
  size: 0.05,
  color: '#ffffff',
  background: false,
  keyframes: [],
  font: 'system',
  align: 'center',
  stroke: null,
  shadow: false,
  animIn: { kind: 'none', durationUs: 400_000 },
  animOut: { kind: 'none', durationUs: 400_000 },
  animLoop: { kind: 'none', speed: 1 },
  spans: [],
  ...overrides,
})

const layout = (value: EngineText, typewriter = false) =>
  layoutText(value, value.size, 1000, 1000, measure, (font) => font, typewriter)

const lineTexts = (value: EngineText) =>
  layout(value).lines.map((line) =>
    line.pieces.map((piece) => piece.text).join('')
  )

describe('layoutText', () => {
  test('sizes the bitmap from the content and the padding', () => {
    const result = layout(text())
    expect(result.fontSize).toBe(50)
    expect(result.lines).toHaveLength(1)
    expect(result.lines[0]!.width).toBe(11 * 25)
    expect(result.width).toBe(Math.ceil(275 + 2 * 20))
    expect(result.height).toBe(Math.ceil(50 + 2 * 10))
  })

  test('wraps greedily at 90% of the frame width', () => {
    const words = Array.from({ length: 12 }, () => 'abcdefgh').join(' ')
    const lines = lineTexts(text({ text: words, size: 0.1 }))
    expect(lines.map((line) => line.trimEnd())).toEqual([
      'abcdefgh abcdefgh',
      'abcdefgh abcdefgh',
      'abcdefgh abcdefgh',
      'abcdefgh abcdefgh',
      'abcdefgh abcdefgh',
      'abcdefgh abcdefgh',
    ])
    expect(lines[0]!.endsWith(' ')).toBe(true)
  })

  test('never breaks or fits words at a no-break space, like Android', () => {
    const words = Array.from({ length: 12 }, () => 'abcd efg').join(' ')
    const result = layout(text({ text: words, size: 0.1 }))
    expect(result.lines.map((line) => line.pieces.length)).toEqual([
      4, 4, 4, 4, 4, 3,
    ])
    expect(
      layout(text({ text: 'a'.repeat(30) + ' ' + 'a'.repeat(29) })).fontSize
    ).toBeCloseTo(30, 5)
  })

  test('keeps explicit line breaks and empty lines', () => {
    const result = layout(text({ text: 'one\n\ntwo' }))
    expect(result.lines).toHaveLength(3)
    expect(result.lines[1]!.pieces).toEqual([])
    expect(result.lines[2]!.top).toBe(100)
  })

  test('shrinks the font so the widest word fits', () => {
    const result = layout(text({ text: 'a'.repeat(60), size: 0.1 }))
    expect(result.fontSize).toBeCloseTo(30, 5)
    expect(result.lines[0]!.width).toBeCloseTo(900, 5)
  })

  test('aligns lines inside the widest line', () => {
    const value = { text: 'a\nabcd' }
    const left = layout(text({ ...value, align: 'left' })).lines
    const center = layout(text({ ...value, align: 'center' })).lines
    const right = layout(text({ ...value, align: 'right' })).lines
    expect(left[0]!.left - left[1]!.left).toBe(0)
    expect(center[0]!.left - center[1]!.left).toBe(37.5)
    expect(right[0]!.left - right[1]!.left).toBe(75)
  })

  test('adds the stroke and shadow bleed to the padding', () => {
    const result = layout(
      text({ stroke: { color: '#000000', width: 0.2 }, shadow: true })
    )
    expect(result.strokeWidth).toBe(10)
    expect(result.shadowRadius).toBe(4)
    expect(result.shadowDy).toBe(2)
    expect(result.originX).toBeCloseTo(20 + 5 + 4 - result.lines[0]!.left, 5)
    expect(result.height).toBe(Math.ceil(50 + 2 * (10 + 9) + 2))
  })

  test('styles words through spans', () => {
    const result = layout(
      text({
        text: 'big small',
        spans: [
          { start: 0, end: 3, color: '#ff0000', sizeScale: 2, font: 'wide' },
        ],
      })
    )
    const [big, space, small] = result.lines[0]!.pieces
    expect(big).toMatchObject({
      text: 'big',
      color: '#ff0000',
      size: 100,
      family: 'wide',
      width: 300,
    })
    expect(space).toMatchObject({ text: ' ', color: '#ffffff', x: 300 })
    expect(small).toMatchObject({ text: 'small', x: 325 })
    expect(result.lines[0]!.baseline).toBe(80)
    expect(result.lines[0]!.bottom).toBe(100)
  })

  test('maps typewriter characters to their line and right edge', () => {
    const value = text({ text: 'ab\ncd', align: 'left' })
    const result = layout(value, true)
    const reveal = result.reveal!
    expect(reveal.count).toBe(4)
    expect([...reveal.lineOf]).toEqual([0, 0, 1, 1])
    expect([...reveal.rights]).toEqual([
      result.originX + 25,
      result.originX + 50,
      result.originX + 25,
      result.originX + 50,
    ])
    expect(reveal.tops[0]).toBe(0)
    expect(reveal.tops[1]).toBe(result.originY + 50)
    expect(reveal.bottoms[1]).toBe(result.height)
  })

  test('skips the reveal map for other animations', () => {
    expect(layout(text()).reveal).toBeNull()
  })
})

describe('textBoxes', () => {
  test('one box covers the whole text inside the effect margin', () => {
    const result = layout(text({ animLoop: { kind: 'glow', speed: 1 } }))

    expect(result.margin).toBeGreaterThan(0)
    expect(textBoxes(result, false)).toEqual([
      {
        x: result.margin,
        y: result.margin,
        width: result.width - result.margin * 2,
        height: result.height - result.margin * 2,
      },
    ])
  })

  test('each line gets a box as wide as its words, and blank lines none', () => {
    const boxes = textBoxes(layout(text({ text: 'Hi\n\nHello' })), true)

    expect(boxes.map((box) => box.width)).toEqual([50 + 40, 125 + 40])
    expect(boxes.map((box) => box.y)).toEqual([5, 105])
    expect(boxes.map((box) => box.height)).toEqual([60, 60])
    expect(boxes[0]!.x).toBe(37.5)
  })
})
