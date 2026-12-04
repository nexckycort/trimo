import { describe, expect, test } from 'bun:test'
import {
  remapSpans,
  sameSpans,
  spanStyleAt,
  styleSpans,
  textRuns,
  wordRanges,
} from './text-spans.ts'

describe('wordRanges', () => {
  test('finds each word with its character range', () => {
    expect(wordRanges(' Hola  mundo\nfeliz')).toEqual([
      { start: 1, end: 5, word: 'Hola' },
      { start: 7, end: 12, word: 'mundo' },
      { start: 13, end: 18, word: 'feliz' },
    ])
    expect(wordRanges('   ')).toEqual([])
  })
})

describe('styleSpans', () => {
  test('styles a word', () => {
    expect(styleSpans('hola mundo', [], 5, 10, { color: '#ffd60a' })).toEqual([
      { start: 5, end: 10, color: '#ffd60a' },
    ])
  })

  test('layers a second attribute and splits where the styles differ', () => {
    const colored = styleSpans('hola mundo', [], 0, 10, { color: '#ff453a' })
    expect(
      styleSpans('hola mundo', colored, 5, 10, { font: 'Anton-Regular' })
    ).toEqual([
      { start: 0, end: 5, color: '#ff453a' },
      { start: 5, end: 10, font: 'Anton-Regular', color: '#ff453a' },
    ])
  })

  test('merges neighbours that end up with the same style', () => {
    const first = styleSpans('a b c', [], 0, 1, { sizeScale: 1.5 })
    expect(styleSpans('a b c', first, 1, 5, { sizeScale: 1.5 })).toEqual([
      { start: 0, end: 5, sizeScale: 1.5 },
    ])
  })

  test('null clears an attribute, and a cleared range leaves no span', () => {
    const styled = styleSpans('hola', [], 0, 4, {
      color: '#ff453a',
      sizeScale: 1.5,
    })
    expect(styleSpans('hola', styled, 0, 4, { color: null })).toEqual([
      { start: 0, end: 4, sizeScale: 1.5 },
    ])
    expect(
      styleSpans('hola', styled, 0, 4, { color: null, sizeScale: null })
    ).toEqual([])
  })

  test('clamps the scale, drops a scale of 1 and ignores invalid colors', () => {
    expect(styleSpans('hola', [], 0, 4, { sizeScale: 9 })).toEqual([
      { start: 0, end: 4, sizeScale: 2 },
    ])
    expect(styleSpans('hola', [], 0, 4, { sizeScale: 1 })).toEqual([])
    expect(styleSpans('hola', [], 0, 4, { color: 'red' })).toEqual([])
  })

  test('keeps the range inside the text', () => {
    expect(styleSpans('hola', [], -3, 99, { color: '#000000' })).toEqual([
      { start: 0, end: 4, color: '#000000' },
    ])
    expect(styleSpans('hola', [], 3, 1, { color: '#000000' })).toEqual([])
  })
})

describe('spanStyleAt', () => {
  const spans = [
    { start: 0, end: 4, color: '#ff453a' },
    { start: 5, end: 10, color: '#ff453a', sizeScale: 1.5 },
  ]

  test('reports what the whole range shares', () => {
    expect(spanStyleAt(spans, 5, 10)).toEqual({
      color: '#ff453a',
      sizeScale: 1.5,
    })
    expect(spanStyleAt(spans, 0, 10)).toEqual({})
    expect(spanStyleAt(spans, 0, 4)).toEqual({ color: '#ff453a' })
  })
})

describe('remapSpans', () => {
  const spans = [{ start: 5, end: 10, color: '#ffd60a' }]

  test('shifts spans after an edit before them', () => {
    expect(remapSpans('hola mundo', '¡hola mundo', spans)).toEqual([
      { start: 6, end: 11, color: '#ffd60a' },
    ])
  })

  test('a retyped word keeps its style', () => {
    expect(remapSpans('hola mundo', 'hola gente', spans)).toEqual([
      { start: 5, end: 10, color: '#ffd60a' },
    ])
    expect(remapSpans('hola mundo', 'hola mundos', spans)).toEqual([
      { start: 5, end: 11, color: '#ffd60a' },
    ])
  })

  test('a new word typed after a space is not styled', () => {
    expect(remapSpans('hola mundo', 'hola mundo feliz', spans)).toEqual(spans)
  })

  test('styles follow their words when other words move around them', () => {
    const styled = [
      { start: 0, end: 4, color: '#ff453a' },
      { start: 5, end: 10, sizeScale: 1.5 },
    ]

    expect(remapSpans('hola mundo', '¡hola, gran mundo!', styled)).toEqual([
      { start: 1, end: 6, color: '#ff453a' },
      { start: 12, end: 18, sizeScale: 1.5 },
    ])
  })

  test('a styled phrase keeps its spaces styled', () => {
    expect(
      remapSpans('di hola mundo', 'hola mundo', [
        { start: 3, end: 13, color: '#ffd60a' },
      ])
    ).toEqual([{ start: 0, end: 10, color: '#ffd60a' }])
  })

  test('deleting a styled word drops its span', () => {
    expect(remapSpans('hola mundo', 'hola ', spans)).toEqual([])
  })
})

describe('sameSpans', () => {
  test('treats missing and empty spans as equal and compares by value', () => {
    expect(sameSpans(undefined, [])).toBe(true)
    expect(
      sameSpans(
        [{ start: 0, end: 1, color: '#000000' }],
        [{ start: 0, end: 1, color: '#000000' }]
      )
    ).toBe(true)
    expect(sameSpans([{ start: 0, end: 1 }], [{ start: 0, end: 2 }])).toBe(
      false
    )
  })
})

describe('textRuns', () => {
  test('cuts the text where its style changes', () => {
    expect(
      textRuns('di hola mundo', [{ start: 3, end: 7, color: '#ffd60a' }])
    ).toEqual([
      { text: 'di ', start: 0, style: {} },
      { text: 'hola', start: 3, style: { color: '#ffd60a' } },
      { text: ' mundo', start: 7, style: {} },
    ])
  })

  test('plain text is one run, and an empty text none', () => {
    expect(textRuns('hola', [])).toEqual([
      { text: 'hola', start: 0, style: {} },
    ])
    expect(textRuns('', [])).toEqual([])
  })
})
