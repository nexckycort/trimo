import { describe, expect, test } from 'bun:test'
import { revealWordEnds, writeRevealCut } from './text-reveal.ts'

const cut = (
  fraction: number,
  by: 'letter' | 'word' | 'wordFade',
  text = 'one two'
) =>
  writeRevealCut(
    { shown: 0, next: 0, nextOpacity: 0 },
    fraction,
    by,
    text.replaceAll('\n', '').length,
    revealWordEnds(text)
  )

test('word ends count characters without the line breaks', () => {
  expect(revealWordEnds('one two')).toEqual([3, 7])
  expect(revealWordEnds('one\ntwo  x\n\ny')).toEqual([3, 6, 9, 10])
  expect(revealWordEnds('  ')).toEqual([])
})

describe('writeRevealCut', () => {
  test('letters appear one at a time', () => {
    expect(cut(-1, 'letter').shown).toBe(0)
    expect(cut(2, 'letter').shown).toBe(7)
    expect(cut(0, 'letter').shown).toBe(0)
    expect(cut(0.5, 'letter').shown).toBe(3)
    expect(cut(0.999, 'letter').shown).toBe(6)
    expect(cut(1, 'letter').shown).toBe(7)
  })

  test('words appear whole', () => {
    expect(cut(0.49, 'word').shown).toBe(0)
    expect(cut(0.5, 'word').shown).toBe(3)
    expect(cut(1, 'word').shown).toBe(7)
  })

  test('the next word fades in', () => {
    expect(cut(0.75, 'wordFade')).toEqual({
      shown: 3,
      next: 7,
      nextOpacity: 0.5,
    })
    expect(cut(1, 'wordFade')).toEqual({ shown: 7, next: 7, nextOpacity: 0 })
  })

  test('text without words shows nothing until it ends', () => {
    expect(cut(0.5, 'wordFade', '  ').shown).toBe(0)
  })
})
