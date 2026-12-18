import { expect, test } from 'bun:test'
import {
  captionReplacements,
  captionShiftRangeUs,
  replaceCaptionText,
  shiftCaptions,
} from './caption-batch.ts'
import { addCaptionCues, captionsInOrder, CAPTION_STYLES } from './captions.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { commit, createHistory, undo } from './history.ts'
import { addText, styleTextRange } from './text.ts'
import { projectEndUs } from './timeline.ts'

const sample = (text = 'Sol solar, SOL.') =>
  addCaptionCues(
    addText(projectWith(videoAsset('clip', 5_000_000)), 'title', 0, 'SOL'),
    [
      { startUs: 250_000, endUs: 1_500_000, text },
      { startUs: 2_000_000, endUs: 4_800_000, text: 'sol' },
    ],
    'classic',
    (index) => `caption-${index}`
  )

const search = {
  find: 'sol',
  replacement: 'Luna',
  wholeWord: true,
  matchCase: false,
}

test('replaces whole words regardless of case without touching titles', () => {
  const project = sample()
  expect(captionReplacements(project, search)).toEqual({
    changes: [
      {
        id: 'caption-0',
        startUs: 250_000,
        before: 'Sol solar, SOL.',
        after: 'Luna solar, Luna.',
      },
      { id: 'caption-1', startUs: 2_000_000, before: 'sol', after: 'Luna' },
    ],
    skipped: 0,
  })
  const next = replaceCaptionText(project, search)
  expect(next.texts.map((text) => text.text)).toEqual([
    'SOL',
    'Luna solar, Luna.',
    'Luna',
  ])
  expect(next.texts[0]).toBe(project.texts[0])
  expect(undo(commit(createHistory(project), next)).present).toBe(project)
})

test('does not turn a whole caption into whitespace or trim leftover spaces', () => {
  const project = sample()
  const remove = { ...search, replacement: '' }
  const patch = captionReplacements(project, remove)
  expect(patch.skipped).toBe(1)
  expect(patch.changes).toHaveLength(1)
  expect(patch.changes[0]?.after).toBe(' solar, .')
  expect(replaceCaptionText(project, remove).texts[2]).toBe(project.texts[2])
})

test('search treats metacharacters literally and preserves Unicode boundaries', () => {
  const project = sample('Ana + Anaño ÁNA Ana_5 Ana\u0301 a.b')
  expect(
    captionReplacements(project, { ...search, find: 'ana', replacement: 'Lu' })
      .changes[0]?.after
  ).toBe('Lu + Anaño ÁNA Ana_5 Ana\u0301 a.b')
  expect(
    captionReplacements(project, {
      ...search,
      find: 'a.b',
      replacement: '$&',
      matchCase: true,
    }).changes[0]?.after
  ).toBe('Ana + Anaño ÁNA Ana_5 Ana\u0301 $&')
  expect(
    captionReplacements(project, {
      find: 'Ana',
      replacement: 'Lu',
      wholeWord: false,
      matchCase: true,
    }).changes[0]?.after
  ).toBe('Lu + Luño ÁNA Lu_5 Lu\u0301 a.b')
})

test('leaves unaffected word styling attached to the right word', () => {
  const color = CAPTION_STYLES.bold.color
  const project = styleTextRange(sample(), 'caption-0', 4, 9, { color })
  expect(
    captionsInOrder(replaceCaptionText(project, search))[0]?.spans
  ).toEqual([{ start: 5, end: 10, color }])
})

test('whole-word searches can replace double spaces', () => {
  const next = replaceCaptionText(sample('Hola  mila.'), {
    ...search,
    find: '  ',
    replacement: ' ',
  })
  expect(next.texts[1]?.text).toBe('Hola mila.')
})

test('a trailing space is literal and only the leading word edge is required', () => {
  const next = replaceCaptionText(sample('girasol sol solar'), {
    ...search,
    find: 'sol ',
    replacement: '',
  })
  expect(next.texts[1]?.text).toBe('girasol solar')
})

test('an empty search or a space with no matches preserves the project', () => {
  const project = sample('Sol')
  expect(replaceCaptionText(project, { ...search, find: '' })).toBe(project)
  expect(
    replaceCaptionText(project, { ...search, find: ' ', replacement: '' })
  ).toBe(project)
})

test('shifts captions by a shared delta at both timeline edges', () => {
  const project = sample()
  expect(captionShiftRangeUs(project)).toEqual({
    minUs: -250_000,
    maxUs: 200_000,
  })
  const earlier = shiftCaptions(project, -500_000)
  expect(
    captionsInOrder(earlier).map((cue) => [cue.startUs, cue.endUs])
  ).toEqual([
    [0, 1_250_000],
    [1_750_000, 4_550_000],
  ])
  const later = shiftCaptions(project, 500_000)
  expect(captionsInOrder(later).map((cue) => [cue.startUs, cue.endUs])).toEqual(
    [
      [450_000, 1_700_000],
      [2_200_000, 5_000_000],
    ]
  )
  expect(projectEndUs(later)).toBe(projectEndUs(project))
  expect(shiftCaptions(later, 1)).toBe(later)
  expect(shiftCaptions(earlier, -1)).toBe(earlier)
  expect(later.texts[0]).toBe(project.texts[0])
})

test('the earliest caption limits shifts even when texts are unsorted', () => {
  const project = sample()
  const earlier = shiftCaptions(
    { ...project, texts: project.texts.toReversed() },
    -500_000
  )
  expect(earlier.texts.map((cue) => cue.startUs)).toEqual([1_750_000, 0, 0])
})

test('shifts by microseconds rounded to the nearest integer', () => {
  const project = sample()
  expect(shiftCaptions(project, 500).texts[1]?.startUs).toBe(250_500)
  expect(shiftCaptions(project, 499.6).texts[1]?.startUs).toBe(250_500)
})

test('zero and non-finite offsets preserve the project', () => {
  const project = sample()
  expect(shiftCaptions(project, 0)).toBe(project)
  expect(shiftCaptions(project, NaN)).toBe(project)
  expect(shiftCaptions(project, Infinity)).toBe(project)
})

test('a project without captions has no shift range', () => {
  const project = projectWith(videoAsset('clip', 5_000_000))
  expect(captionShiftRangeUs(project)).toBeNull()
  expect(shiftCaptions(project, 500)).toBe(project)
})
