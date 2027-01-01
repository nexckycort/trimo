import { expect, test } from 'bun:test'
import { captionSources } from './captions.ts'
import { sameCaptionSources, sharedWordStyle } from './editor-text.ts'
import {
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { wordRanges } from './text-spans.ts'

test('caption validity follows media and timing across clip identity changes', () => {
  const sources = captionSources(projectWith(videoAsset('a', 1_000_000)))
  const source = sources.at(0)!
  expect(
    sameCaptionSources(sources, [{ ...source, clipId: 'replacement' }])
  ).toBe(true)
  expect(sameCaptionSources(sources, [])).toBe(false)
  for (const change of [
    { uri: 'other' },
    { inUs: 1 },
    { outUs: 1 },
    { offsetUs: 1 },
    { speed: 2 },
  ]) {
    expect(sameCaptionSources(sources, [{ ...source, ...change }])).toBe(false)
  }
})

test('selected words distinguish inherited, explicit and mixed styles', () => {
  const text = {
    ...textOverlay('one two', 0, 1_000_000),
    spans: [{ start: 0, end: 3, font: 'serif', sizeScale: 2 }],
  }
  const words = wordRanges(text.text)
  expect(sharedWordStyle(text, words.slice(0, 1))).toMatchObject({
    font: 'serif',
    sizeScale: 2,
  })
  expect(sharedWordStyle(text, words.slice(1))).toMatchObject({
    font: 'same',
    sizeScale: 1,
  })
  expect(sharedWordStyle(text, words)).toMatchObject({
    font: '',
    sizeScale: null,
  })
})
